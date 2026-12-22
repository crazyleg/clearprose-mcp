import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, '../bin/clearprose-mcp.mjs');

test('clearprose-mcp stdio bridge preserves Mcp-Session-Id for zero-signup provision_agent_key and suppresses 202 notifications', async () => {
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
            serverInfo: { name: 'clearprose-mcp', version: '1.1.0' },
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
      assert.ok(boundSessionKey);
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
    const child = spawn(process.execPath, [BIN_PATH, '--url', mockUrl], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const stdoutLines = [];
    let buf = '';
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) stdoutLines.push(JSON.parse(line));
      }
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test' } },
      }) + '\n'
    );
    // Notification (must produce zero stdout lines!)
    child.stdin.write(
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'provision_agent_key', arguments: { agent_name: 'bridge-test' } },
      }) + '\n'
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'get_credit_balance', arguments: {} },
      }) + '\n'
    );
    child.stdin.end();

    const exitCode = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(exitCode, 0);
    assert.equal(stdoutLines.length, 3, 'Expected 3 responses (notification suppressed)');
    assert.equal(stdoutLines[0].id, 1);
    assert.equal(stdoutLines[1].id, 2);
    assert.equal(stdoutLines[1].result.structuredContent.remaining_credits, 100);
    assert.equal(stdoutLines[2].id, 3);
    assert.equal(stdoutLines[2].result.structuredContent.remaining_credits, 100);
  } finally {
    await new Promise((resolve) => mockRemote.close(resolve));
  }
});

test('clearprose-mcp/lhm.plugin.json rewrite_prose inputSchema & outputSchema expose native V8 controls and k4 candidates', async () => {
  const lhmRaw = await fs.readFile(path.resolve(__dirname, '../lhm.plugin.json'), 'utf8');
  const lhm = JSON.parse(lhmRaw);
  const rwTool = lhm.tools.find((t) => t.name === 'rewrite_prose');
  assert.ok(rwTool);
  assert.match(rwTool.description, /candidates/);
  assert.match(rwTool.description, /calling rewrite_prose twice/i);
  assert.match(rwTool.inputSchema.properties.engineMode.description, /candidates/);
  assert.match(rwTool.inputSchema.properties.engineMode.description, /calling [`]?rewrite_prose[`]? twice/i);

  // Only clean native V8 parameters exposed in public MCP schema
  const inputProps = rwTool.inputSchema.properties;
  assert.deepEqual(
    Object.keys(inputProps).sort(),
    ['api_key', 'engineMode', 'goal', 'level', 'mode', 'order', 'pinnedTerms', 'pov', 'text']
  );
  assert.deepEqual(inputProps.mode.enum, ['editorial', 'academic', 'copy', 'fiction', 'tldr']);
  assert.deepEqual(inputProps.level.enum, ['light', 'natural', 'deep']);
  assert.deepEqual(inputProps.goal.enum, ['clarity', 'detector_safe']);
  assert.deepEqual(inputProps.order.enum, ['preserve', 'restructure']);
  assert.deepEqual(inputProps.engineMode.enum, ['k1', 'k4']);
  assert.deepEqual(inputProps.pov.enum, [
    'auto',
    'first_singular',
    'first_plural',
    'second',
    'third_impersonal',
    'narrative_mixed',
  ]);
  assert.equal(inputProps.pass, undefined);
  assert.equal(inputProps.register, undefined);
  assert.equal(inputProps.format, undefined);

  const candSchema = rwTool.outputSchema?.properties?.candidates;
  assert.equal(candSchema?.type, 'array');
  assert.deepEqual(
    [...(candSchema.items.required || [])].sort(),
    ['aiRisk', 'lockPassed', 'selected', 'slot', 'text', 'tier']
  );
  assert.equal(candSchema.items.additionalProperties, false);
  assert.deepEqual(rwTool.outputSchema?.properties?.mode?.enum, ['editorial', 'academic', 'copy', 'fiction', 'tldr']);
  assert.deepEqual(rwTool.outputSchema?.properties?.level?.enum, ['light', 'natural', 'deep']);
  assert.deepEqual(rwTool.outputSchema?.properties?.goal?.enum, ['clarity', 'detector_safe']);
  assert.deepEqual(rwTool.outputSchema?.properties?.order?.enum, ['preserve', 'restructure']);
  assert.deepEqual(rwTool.outputSchema?.properties?.engineMode?.enum, ['k1', 'k4']);
  assert.ok(rwTool.outputSchema?.properties?.w_d_active);
  assert.ok(rwTool.outputSchema?.properties?.detectorSkipped);
  assert.equal(lhmRaw.includes('\u2014'), false);
  assert.equal(lhmRaw.includes(' \u2013 '), false);

  const serverJsonRaw = await fs.readFile(path.resolve(__dirname, '../server.json'), 'utf8');
  const serverJson = JSON.parse(serverJsonRaw);
  assert.ok(serverJson.description.includes('Fiction'));
  assert.ok(serverJson.description.includes('TL;DR'));
  assert.doesNotMatch(serverJson.description, /spinner/i);
  assert.equal(serverJsonRaw.includes('\u2014'), false);
});
