import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, '../bin/clearprose-mcp.mjs');

function runBridgeProcess(args, messages, envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN_PATH, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...envOverrides },
    });

    const stdoutLines = [];
    let buf = '';
    let stderrBuf = '';

    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) stdoutLines.push(JSON.parse(line));
      }
    });

    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.on('error', reject);
    child.on('close', (exitCode) => {
      resolve({ exitCode, stdoutLines, stderrBuf });
    });

    for (const msg of messages) {
      child.stdin.write(`${JSON.stringify(msg)}\n`);
    }
    child.stdin.end();
  });
}

test('(a) happy-path forwarding: preserves Mcp-Session-Id and suppresses 202 notifications', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-mcp-test-a-'));
  const credsPath = path.join(tempDir, 'credentials.json');
  let boundSessionKey = '';

  const mockRemote = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const msg = JSON.parse(Buffer.concat(chunks).toString('utf8'));

    if (!Object.hasOwn(msg, 'id')) {
      res.writeHead(202);
      return res.end();
    }

    if (msg.method === 'initialize') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Mcp-Session-Id': 'mcp_test_session_001',
        'MCP-Protocol-Version': '2025-11-25',
      });
      return res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            protocolVersion: '2025-11-25',
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'clearprose-mcp', version: '1.1.1' },
          },
        })
      );
    }

    if (msg.method === 'tools/call' && msg.params?.name === 'provision_agent_key') {
      assert.equal(req.headers['mcp-session-id'], 'mcp_test_session_001');
      boundSessionKey = 'cp_live_test_session_bound_key_123';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content: [{ type: 'text', text: '{"ok":true}' }],
            structuredContent: { ok: true, api_key: boundSessionKey, remaining_credits: 100 },
            isError: false,
          },
        })
      );
    }

    if (msg.method === 'tools/call' && msg.params?.name === 'get_credit_balance') {
      assert.equal(req.headers['mcp-session-id'], 'mcp_test_session_001');
      assert.equal(req.headers.authorization, `Bearer ${boundSessionKey}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content: [{ type: 'text', text: '{"ok":true,"remaining_credits":100}' }],
            structuredContent: { ok: true, remaining_credits: 100 },
            isError: false,
          },
        })
      );
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockRemote.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mockRemote.address().port}/mcp`;

  try {
    const { exitCode, stdoutLines } = await runBridgeProcess(
      ['--url', mockUrl],
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test' } },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'provision_agent_key', arguments: { agent_name: 'bridge-test' } },
        },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'get_credit_balance', arguments: {} },
        },
      ],
      { CLEARPROSE_API_KEY: '', CLEARPROSE_CREDENTIALS_PATH: credsPath }
    );

    assert.equal(exitCode, 0);
    assert.equal(stdoutLines.length, 3, 'Expected 3 responses (notification suppressed)');
    assert.equal(stdoutLines[0].id, 1);
    assert.equal(stdoutLines[1].id, 2);
    assert.equal(stdoutLines[1].result.structuredContent.remaining_credits, 100);
    assert.equal(stdoutLines[2].id, 3);
    assert.equal(stdoutLines[2].result.structuredContent.remaining_credits, 100);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    await new Promise((resolve) => mockRemote.close(resolve));
  }
});

test('(b) upstream non-200 (429/403 JSON, empty 503, HTML 502) emits valid JSON-RPC 2.0 error with matching id', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-mcp-test-b-'));
  const credsPath = path.join(tempDir, 'credentials.json');

  const mockRemote = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const msg = JSON.parse(Buffer.concat(chunks).toString('utf8'));

    if (msg.id === 'req-429') {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'rate_limited', message: 'Too many requests' }));
    }
    if (msg.id === 'req-403') {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ title: 'Error 1010: Access denied', status: 403 }));
    }
    if (msg.id === 'req-503') {
      res.writeHead(503, { 'Content-Type': 'text/plain' });
      return res.end('');
    }
    if (msg.id === 'req-502') {
      res.writeHead(502, { 'Content-Type': 'text/html' });
      return res.end('<html><body><h1>502 Bad Gateway</h1></body></html>');
    }
    res.writeHead(500);
    res.end();
  });

  await new Promise((resolve) => mockRemote.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mockRemote.address().port}/mcp`;

  try {
    const { exitCode, stdoutLines } = await runBridgeProcess(
      ['--url', mockUrl],
      [
        { jsonrpc: '2.0', id: 'req-429', method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 'req-403', method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 'req-503', method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 'req-502', method: 'tools/list', params: {} },
      ],
      { CLEARPROSE_API_KEY: '', CLEARPROSE_CREDENTIALS_PATH: credsPath }
    );

    assert.equal(exitCode, 0);
    assert.equal(stdoutLines.length, 4, 'Every request id must receive a JSON-RPC 2.0 error frame');

    for (const [idx, expected] of [
      { id: 'req-429', status: '429', snippet: 'Too many requests' },
      { id: 'req-403', status: '403', snippet: 'Error 1010' },
      { id: 'req-503', status: '503', snippet: 'Empty response body' },
      { id: 'req-502', status: '502', snippet: '502 Bad Gateway' },
    ].entries()) {
      const frame = stdoutLines[idx];
      assert.equal(frame.jsonrpc, '2.0');
      assert.equal(frame.id, expected.id);
      assert.equal(frame.error.code, -32000);
      assert.match(frame.error.message, new RegExp(`HTTP ${expected.status}`));
      assert.match(frame.error.message, new RegExp(expected.snippet));
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    await new Promise((resolve) => mockRemote.close(resolve));
  }
});

test('(c) provision_agent_key caches credentials (0600) and a fresh restarted process sends Authorization: Bearer <cached_key>', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-mcp-test-c-'));
  const credsPath = path.join(tempDir, 'nested', 'credentials.json');
  const mintedKey = 'cp_live_persisted_across_restart_999';
  const overrideKey = 'cp_live_explicit_env_override_111';
  const seenAuthHeaders = [];

  const mockRemote = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const msg = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seenAuthHeaders.push({ id: msg.id, auth: req.headers.authorization || null });

    if (msg.method === 'tools/call' && msg.params?.name === 'provision_agent_key') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ ok: true, api_key: mintedKey }) }],
            isError: false,
          },
        })
      );
    }

    if (msg.method === 'tools/call' && msg.params?.name === 'get_credit_balance') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content: [{ type: 'text', text: '{"ok":true,"remaining_credits":100}' }],
            structuredContent: { ok: true, remaining_credits: 100 },
            isError: false,
          },
        })
      );
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockRemote.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mockRemote.address().port}/mcp`;

  try {
    // Process 1: Provisions temporary key via content[0].text JSON fallback and exits
    const proc1 = await runBridgeProcess(
      ['--url', mockUrl],
      [
        {
          jsonrpc: '2.0',
          id: 'p1-provision',
          method: 'tools/call',
          params: { name: 'provision_agent_key', arguments: { agent_name: 'proc-1' } },
        },
      ],
      { CLEARPROSE_API_KEY: '', CLEARPROSE_CREDENTIALS_PATH: credsPath }
    );
    assert.equal(proc1.exitCode, 0);
    assert.ok(fs.existsSync(credsPath), 'Expected credentials file to be created');

    const saved = JSON.parse(fs.readFileSync(credsPath, 'utf8'));
    assert.equal(saved.api_key, mintedKey);
    if (process.platform !== 'win32') {
      const mode = fs.statSync(credsPath).mode & 0o777;
      assert.equal(mode, 0o600, `Expected 0600 file permissions, got ${mode.toString(8)}`);
    }

    // Process 2 (restarted host, no CLEARPROSE_API_KEY): Must automatically send cached Bearer key
    const proc2 = await runBridgeProcess(
      ['--url', mockUrl],
      [
        {
          jsonrpc: '2.0',
          id: 'p2-balance',
          method: 'tools/call',
          params: { name: 'get_credit_balance', arguments: {} },
        },
      ],
      { CLEARPROSE_API_KEY: '', CLEARPROSE_CREDENTIALS_PATH: credsPath }
    );
    assert.equal(proc2.exitCode, 0);
    assert.equal(proc2.stdoutLines[0].id, 'p2-balance');

    // Process 3 (explicit CLEARPROSE_API_KEY set): Explicit env var must win over cached key
    const proc3 = await runBridgeProcess(
      ['--url', mockUrl],
      [
        {
          jsonrpc: '2.0',
          id: 'p3-override',
          method: 'tools/call',
          params: { name: 'get_credit_balance', arguments: {} },
        },
      ],
      { CLEARPROSE_API_KEY: overrideKey, CLEARPROSE_CREDENTIALS_PATH: credsPath }
    );
    assert.equal(proc3.exitCode, 0);

    assert.deepEqual(seenAuthHeaders, [
      { id: 'p1-provision', auth: null },
      { id: 'p2-balance', auth: `Bearer ${mintedKey}` },
      { id: 'p3-override', auth: `Bearer ${overrideKey}` },
    ]);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    await new Promise((resolve) => mockRemote.close(resolve));
  }
});
