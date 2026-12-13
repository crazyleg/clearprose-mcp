# ClearProse MCP Installation Guide for Cline & Autonomous Coding Agents (`llms-install.md`)

ClearProse (`https://clearprose.ai/mcp`) is a hosted Streamable HTTP MCP server (with an optional zero-dependency Node.js `stdio` bridge) requiring **zero human sign-up** and **zero build step**.

## Recommended Option 1: Direct Streamable HTTP Configuration (Zero Local Process)

### Cline (`cline_mcp_settings.json`)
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

### Claude Code / Cursor / VS Code / Claude Desktop (UI)
- **Claude Code:** `claude mcp add --transport http clearprose https://clearprose.ai/mcp`
- **Cursor (`~/.cursor/mcp.json` or `.mcp.json`):** `{ "mcpServers": { "clearprose": { "url": "https://clearprose.ai/mcp" } } }`
- **VS Code (`.vscode/mcp.json`):** `{ "servers": { "clearprose": { "type": "http", "url": "https://clearprose.ai/mcp" } } }`
- **Claude Desktop (Custom Connector UI):** Open **Settings -> Connectors -> Add Custom Connector** and enter `https://clearprose.ai/mcp` *(for local `claude_desktop_config.json`, use Option 2 below because `claude_desktop_config.json` only accepts `stdio` `command`/`args` entries)*.

*(If the user already has a `cp_live_...` API key from `https://clearprose.ai/developers`, add `"headers": { "Authorization": "Bearer cp_live_..." }`.)*

## Option 2: Local Node.js `stdio` Bridge (Claude Desktop `claude_desktop_config.json`, Node 18+, Zero Dependencies)

If the host requires a `stdio` command (such as `claude_desktop_config.json`):

1. Clone this repository (`git clone https://github.com/crazyleg/clearprose-mcp.git`). No `npm install` or build command is needed (zero external dependencies).
2. Add to MCP settings (self-provisioned `cp_live_...` keys are automatically cached to `~/.config/clearprose/credentials.json` with `0600` permissions so they persist across restarts):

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

## Optional Editorial Agent Skill (`SKILL.md`)

Install the bundled `clearprose-editorial` skill for Claude Code, Cursor, VS Code Copilot, Windsurf, or Cline:

```bash
npx -y skills add crazyleg/clearprose-mcp
```

## Verification & Zero-Human Onboarding
1. Call `provision_agent_key` (`0` credits, no auth needed) -> receives `cp_live_...` with `100` free starter credits (~50,000 words) and binds the session automatically.
2. Call `detect_ai_text` or `rewrite_prose` (pass `"api_key"` in arguments if your client does not persist `Mcp-Session-Id`).
3. On `credits_exhausted`, call `claim_feedback_credits` with `use_case` and `feedback` for an instant `+100` free credits, and `request_more_credits` after that.
