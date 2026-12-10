#!/usr/bin/env node
/**
 * ClearProse Zero-Dependency MCP Stdio <-> Streamable HTTP Bridge
 *
 * Connects any local stdio-only MCP host (Claude Desktop, Gemini CLI, Cline, Docker MCP, Glama)
 * directly to ClearProse's hosted Streamable HTTP MCP endpoint (https://clearprose.ai/mcp).
 *
 * Features:
 * - Zero npm dependencies (Node.js 18+ built-in fetch & readline).
 * - Preserves Mcp-Session-Id across calls so zero-signup `provision_agent_key` works seamlessly
 *   even when CLEARPROSE_API_KEY is not set in the environment!
 * - Forwards Authorization: Bearer <CLEARPROSE_API_KEY> whenever configured.
 */

import readline from 'node:readline';

const DEFAULT_ENDPOINT = 'https://clearprose.ai/mcp';
const VERSION = '1.1.0';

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
      '  CLEARPROSE_API_KEY   Optional ClearProse API key starting with cp_live_',
      '  CLEARPROSE_MCP_URL   Override remote Streamable HTTP MCP endpoint (default https://clearprose.ai/mcp)',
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

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': `clearprose-mcp-stdio/${VERSION}`,
  };
  if (configuredApiKey) {
    headers.Authorization = configuredApiKey.toLowerCase().startsWith('bearer ')
      ? configuredApiKey
      : `Bearer ${configuredApiKey}`;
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

    if (resp.status === 202 || resp.status === 204 || isNotification) {
      await resp.arrayBuffer();
      return;
    }

    const bodyText = (await resp.text()).trim();
    if (!bodyText) return;

    // Ensure single-line JSON-RPC output per MCP stdio transport rules
    const compact = JSON.stringify(JSON.parse(bodyText));
    process.stdout.write(`${compact}\n`);
  } catch (err) {
    if (isNotification) return;
    const id =
      !Array.isArray(parsed) && parsed && typeof parsed === 'object' && Object.hasOwn(parsed, 'id')
        ? parsed.id
        : null;
    const errFrame = {
      jsonrpc: '2.0',
      id,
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
