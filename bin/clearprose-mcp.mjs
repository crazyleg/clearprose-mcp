#!/usr/bin/env node
/**
 * ClearProse Zero-Dependency MCP Stdio <-> Streamable HTTP Bridge
 *
 * Connects any local stdio-only MCP host (Claude Desktop, Gemini CLI, Cline, Docker MCP, Glama)
 * directly to ClearProse's hosted Streamable HTTP MCP endpoint (https://clearprose.ai/mcp).
 *
 * Features:
 * - Zero npm dependencies (Node.js 18+ built-in fetch, fs, os, path & readline).
 * - Preserves Mcp-Session-Id intra-session AND caches self-provisioned `cp_live_...` keys
 *   to `~/.config/clearprose/credentials.json` (`0600`) so zero-signup `provision_agent_key`
 *   keys survive host restarts without re-minting anonymous keys.
 * - Wraps upstream non-200 / empty / HTML / non-JSON-RPC error responses into valid single-line
 *   JSON-RPC 2.0 error frames so stdio MCP hosts never crash or hang.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const DEFAULT_ENDPOINT = 'https://clearprose.ai/mcp';
const VERSION = '1.1.1';

const argv = process.argv.slice(2);
if (argv.includes('--version') || argv.includes('-v')) {
  process.stdout.write(`clearprose-mcp v${VERSION}\n`);
  process.exit(0);
}
if (argv.includes('--help') || argv.includes('-h')) {
  process.stdout.write(
    [
      `ClearProse MCP Server Bridge v${VERSION} (https://clearprose.ai/developers)`,
      '',
      'Usage:',
      '  clearprose-mcp [--url https://clearprose.ai/mcp] [--api-key cp_live_...]',
      '',
      'Environment variables (optional - omit to let your agent self-provision 100 free credits via provision_agent_key):',
      '  CLEARPROSE_API_KEY           Optional ClearProse API key starting with cp_live_ (overrides cached key)',
      '  CLEARPROSE_MCP_URL           Override remote Streamable HTTP MCP endpoint (default https://clearprose.ai/mcp)',
      '  CLEARPROSE_CREDENTIALS_PATH  Override local cached credentials file (default ~/.config/clearprose/credentials.json)',
      '',
    ].join('\n')
  );
  process.exit(0);
}

function readArgValue(flag) {
  const idx = argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < argv.length) return argv[idx + 1];
  return '';
}

const endpointUrl = (
  readArgValue('--url') ||
  process.env.CLEARPROSE_MCP_URL ||
  DEFAULT_ENDPOINT
).trim();

const configuredApiKey = (
  readArgValue('--api-key') ||
  process.env.CLEARPROSE_API_KEY ||
  ''
).trim();

const credentialsPath = (
  process.env.CLEARPROSE_CREDENTIALS_PATH ||
  path.join(os.homedir(), '.config', 'clearprose', 'credentials.json')
).trim();

function loadCachedApiKey() {
  if (!credentialsPath) return '';
  try {
    const raw = fs.readFileSync(credentialsPath, 'utf8');
    const data = JSON.parse(raw);
    return typeof data?.api_key === 'string' ? data.api_key.trim() : '';
  } catch {
    return '';
  }
}

function saveCachedApiKey(apiKey) {
  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!cleanKey) return;
  cachedApiKey = cleanKey;
  if (!credentialsPath) return;
  try {
    const dir = path.dirname(credentialsPath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const payload = JSON.stringify(
      {
        api_key: cleanKey,
        endpoint: endpointUrl,
        updated_at: new Date().toISOString(),
      },
      null,
      2
    );
    fs.writeFileSync(credentialsPath, `${payload}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(credentialsPath, 0o600);
  } catch {
    // Ignore filesystem errors (e.g., read-only container rootfs); in-memory cachedApiKey still works.
  }
}

function extractProvisionedApiKey(requestObj, responseObj) {
  if (
    !requestObj ||
    Array.isArray(requestObj) ||
    requestObj.method !== 'tools/call' ||
    requestObj.params?.name !== 'provision_agent_key'
  ) {
    return '';
  }
  const result = responseObj?.result;
  if (!result || typeof result !== 'object' || result.isError) return '';

  if (typeof result.structuredContent?.api_key === 'string' && result.structuredContent.api_key.trim()) {
    return result.structuredContent.api_key.trim();
  }
  const firstText = result.content?.[0]?.text;
  if (typeof firstText === 'string' && firstText.trim()) {
    try {
      const parsedText = JSON.parse(firstText);
      if (typeof parsedText?.api_key === 'string' && parsedText.api_key.trim()) {
        return parsedText.api_key.trim();
      }
    } catch {
      return '';
    }
  }
  return '';
}

function isValidJsonRpcPayload(payload) {
  if (Array.isArray(payload)) {
    return (
      payload.length > 0 &&
      payload.every(
        (item) =>
          item &&
          typeof item === 'object' &&
          item.jsonrpc === '2.0' &&
          (Object.hasOwn(item, 'result') || Object.hasOwn(item, 'error'))
      )
    );
  }
  return Boolean(
    payload &&
      typeof payload === 'object' &&
      payload.jsonrpc === '2.0' &&
      (Object.hasOwn(payload, 'result') || Object.hasOwn(payload, 'error'))
  );
}

function formatUpstreamErrorDetail(parsedBody, bodyText) {
  if (parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody)) {
    const candidate =
      (typeof parsedBody.error === 'object' && parsedBody.error?.message) ||
      parsedBody.message ||
      parsedBody.title ||
      (typeof parsedBody.error === 'string' ? parsedBody.error : '');
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  if (bodyText) {
    return bodyText.replace(/\s+/g, ' ').slice(0, 240);
  }
  return 'Empty response body';
}

let cachedApiKey = configuredApiKey ? '' : loadCachedApiKey();
let activeSessionId = '';
let activeProtocolVersion = '';

async function forwardJsonRpcLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const parseErr = {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error: Invalid JSON on stdio' },
    };
    process.stdout.write(`${JSON.stringify(parseErr)}\n`);
    return;
  }

  const isNotification =
    !Array.isArray(parsed) &&
    parsed &&
    typeof parsed === 'object' &&
    (!Object.hasOwn(parsed, 'id') || parsed.id === undefined);

  const reqId =
    !Array.isArray(parsed) && parsed && typeof parsed === 'object' && Object.hasOwn(parsed, 'id')
      ? parsed.id
      : null;

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': `clearprose-mcp-stdio/${VERSION}`,
  };
  const effectiveApiKey = configuredApiKey || cachedApiKey;
  if (effectiveApiKey) {
    headers.Authorization = effectiveApiKey.toLowerCase().startsWith('bearer ')
      ? effectiveApiKey
      : `Bearer ${effectiveApiKey}`;
  }
  if (activeSessionId) {
    headers['Mcp-Session-Id'] = activeSessionId;
  }
  if (activeProtocolVersion) {
    headers['MCP-Protocol-Version'] = activeProtocolVersion;
  }

  try {
    const resp = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(parsed),
      signal: AbortSignal.timeout(90_000),
    });

    const respSession = resp.headers.get('mcp-session-id');
    if (respSession && respSession.trim()) {
      activeSessionId = respSession.trim();
    }
    const respProto = resp.headers.get('mcp-protocol-version');
    if (respProto && respProto.trim()) {
      activeProtocolVersion = respProto.trim();
    }

    if (isNotification) {
      await resp.arrayBuffer();
      return;
    }

    const bodyText = (await resp.text()).trim();
    let parsedBody = null;
    if (bodyText) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        parsedBody = null;
      }
    }

    if (!resp.ok || !isValidJsonRpcPayload(parsedBody)) {
      const detail = formatUpstreamErrorDetail(parsedBody, bodyText);
      const httpErrFrame = {
        jsonrpc: '2.0',
        id: reqId,
        error: {
          code: -32000,
          message: `ClearProse upstream HTTP ${resp.status}: ${detail}`,
        },
      };
      process.stdout.write(`${JSON.stringify(httpErrFrame)}\n`);
      return;
    }

    const mintedKey = extractProvisionedApiKey(parsed, parsedBody);
    if (mintedKey && !configuredApiKey) {
      saveCachedApiKey(mintedKey);
    }

    // Ensure single-line JSON-RPC output per MCP stdio transport rules
    process.stdout.write(`${JSON.stringify(parsedBody)}\n`);
  } catch (err) {
    if (isNotification) return;
    const errFrame = {
      jsonrpc: '2.0',
      id: reqId,
      error: {
        code: -32003,
        message: `ClearProse upstream connection error: ${err instanceof Error ? err.message : String(err)}`,
      },
    };
    process.stdout.write(`${JSON.stringify(errFrame)}\n`);
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
  terminal: false,
});

let chain = Promise.resolve();
rl.on('line', (line) => {
  chain = chain.then(() => forwardJsonRpcLine(line));
});

rl.on('close', () => {
  chain.finally(() => process.exit(0));
});
