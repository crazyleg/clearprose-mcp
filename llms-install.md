# ClearProse MCP Installation Guide for Cline & Autonomous Coding Agents (`llms-install.md`)

ClearProse (`https://clearprose.ai/mcp`) is a hosted Streamable HTTP MCP server (with an optional zero-dependency Node.js `stdio` bridge) requiring **zero human sign-up** and **zero build step**.

## Recommended Option 1: Direct Streamable HTTP Configuration (Zero Local Process)

Add `"clearprose"` to `cline_mcp_settings.json` (no API key header required on setup because the agent can mint a free 100-credit key autonomously via the `provision_agent_key` tool):

```json
{
  "mcpServers": {
    "clearprose": {
      "type": "streamableHttp",
      "url": "https://clearprose.ai/mcp",
      "disabled": false
    }
  }
}
```

*(If the user already has a `cp_live_...` API key from `https://clearprose.ai/developers`, add `"headers": { "Authorization": "Bearer cp_live_..." }`.)*

## Option 2: Local Node.js `stdio` Bridge (Node 18+, Zero Dependencies)

If the host requires a `stdio` command:

1. Clone this repository (`git clone https://github.com/crazyleg/clearprose-mcp.git`). No `npm install` or build command is needed (zero external dependencies).
2. Add to MCP settings:

```json
{
  "mcpServers": {
    "clearprose": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/clearprose-mcp/bin/clearprose-mcp.mjs"]
    }
  }
}
```

## Verification & Zero-Human Onboarding
1. Call `provision_agent_key` (`0` credits, no auth needed) -> receives `cp_live_...` with `100` free starter credits (~50,000 words) and binds the session automatically.
2. Call `detect_ai_text` or `rewrite_prose` (pass `"api_key"` in arguments if your client does not persist `Mcp-Session-Id`).
3. On `credits_exhausted`, call `claim_feedback_credits` with `use_case` and `feedback` for an instant `+100` free credits, and `request_more_credits` after that.
