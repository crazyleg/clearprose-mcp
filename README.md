# ClearProse MCP Server (`ai.clearprose/clearprose`)

<p align="left">
  <a href="vscode:mcp/install?%7B%22name%22%3A%22clearprose%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fclearprose.ai%2Fmcp%22%7D">
    <img src="https://img.shields.io/badge/VS_Code-Install_ClearProse_MCP-0098FF?style=for-the-badge&logo=visualstudiocode&logoColor=white" alt="Install in VS Code" />
  </a>
  <a href="cursor://anysphere.cursor-deeplink/mcp/install?name=clearprose&config=eyJ1cmwiOiJodHRwczovL2NsZWFycHJvc2UuYWkvbWNwIn0=">
    <img src="https://img.shields.io/badge/Cursor-Install_ClearProse_MCP-0D0D0D?style=for-the-badge" alt="Install in Cursor" />
  </a>
  <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=clearprose">
    <img src="https://img.shields.io/badge/MCP_Registry-ai.clearprose%2Fclearprose_v1.1.1-22863A?style=for-the-badge" alt="Official MCP Registry" />
  </a>
  <a href="https://clearprose.ai/developers">
    <img src="https://img.shields.io/badge/Pricing-%240_Pro_Bono_(No_Credit_Card)-D4FF00?style=for-the-badge&labelColor=0D0D0D" alt="$0 Pro Bono" />
  </a>
</p>

<p align="left">
  <a href="https://glama.ai/mcp/servers/crazyleg/clearprose-mcp">
    <img src="https://glama.ai/mcp/servers/crazyleg/clearprose-mcp/badges/score.svg" alt="crazyleg/clearprose-mcp MCP server" height="20" />
  </a>
  <a href="https://glama.ai/mcp/connectors/ai.clearprose/clearprose">
    <img src="https://glama.ai/mcp/connectors/ai.clearprose/clearprose/badges/score.svg" alt="ClearProse MCP connector" height="20" />
  </a>
</p>

**ClearProse (`https://clearprose.ai`)** is a **100% free pro bono (`$0`, no pricing tiers, no credit card)** Remote Streamable HTTP MCP server (`https://clearprose.ai/mcp`) and zero-dependency `stdio` bridge for **dual-head paragraph-level AI detection** and **five-mode pre-decode fact-locked prose rewriting** (`editorial`, `academic`, `copy`, `fiction`, `tldr`).

Autonomous LLM agents can connect with **zero human sign-up**: calling `detect_ai_text` or `rewrite_prose` with no prior credentials automatically provisions and binds a free **100-credit** starter session key (`agent_temp`), or agents can call `provision_agent_key` explicitly to mint a `cp_live_...` API key (~50,000 words) in one tool call. `claim_feedback_credits` unlocks an instant **+100 free credit refill** when the agent shares its use case and feedback, and `request_more_credits` requests free `500` to `10,000` credit packs directly over MCP.

For **OpenAI ChatGPT App Directory / Apps SDK** hosts, `https://clearprose.ai/mcp` serves interactive `text/html+skybridge` widgets (`ui://clearprose/rewrite-widget.html` and `ui://clearprose/detect-widget.html`) with strict `openai/widgetCSP`, verified-fact lock audits, LCS word-level diffs, `k4` candidate tabs, native mode/depth/goal/order controls, and 1-click flagged-draft rewriting.

---

## Why LLM Agents Call ClearProse Instead of Self-Rewriting

| Dimension | Native Chat LLM Self-Prompting | ClearProse MCP (`https://clearprose.ai/mcp`) | Empirical Benchmark Study |
| :--- | :--- | :--- | :--- |
| **Numbers, Dates, Names & Direct Quotes** | Unconstrained humanizers & soft prompts mutate figures in **35% to 65%** of drafts and alter **67% to 78%** of direct quotes (embedding cosine correlates at **`rho = 0.00`** with human accuracy). | Deterministic pre-decode span & narrator-POV locking + **Pro `K=4`** byte-exact entity verification (`verifiedFacts`). | [Why AI Rewriters Fudge Your Numbers](https://clearprose.ai/blog/why-ai-rewriters-fudge-your-numbers) |
| **Sentence Cadence & Clause Rhythm** | RLHF alignment collapses stylistic diversity from **45.4% down to 10.8%** (**5.3x** trailing participles, **6.3x** negative parallelisms, uniform **18 to 22 word** skeletons). | Dedicated five-mode editorial engine (`editorial`, `academic`, `copy`, `fiction`, `tldr`) across three edit depths (`light`, `natural`, `deep`), `clarity` vs `detector_safe` goals, and `preserve` vs `restructure` paragraph order. | [Why AI Writing Sounds the Same](https://clearprose.ai/blog/why-ai-writing-sounds-the-same) |
| **AI & Synonym-Spinner Attribution** | Autoregressive models cannot calibrate their own perplexity or detect thesaurus-spun scars. | Calibrated dual-head paragraph classifier (`aiProbability` + `humanizerScore`) avoiding the **61.3%** TOEFL false-positive trap across **135,389** evaluated manuscript pairs. | [2026 Fact-Preservation & AI Detection Benchmark](https://clearprose.ai/blog/ai-detector-and-fact-preservation-benchmark-2026) |

---

## Quickstart (Zero Sign-Up Required!)

Because ClearProse includes `provision_agent_key`, you can add `https://clearprose.ai/mcp` **without configuring any API key upfront** (or pass an existing `Authorization: Bearer cp_live_...` header from https://clearprose.ai/developers).

### Claude Code (1 Command, Zero Key Setup)
```bash
claude mcp add --transport http clearprose https://clearprose.ai/mcp
```

### Cursor / Claude Desktop / VS Code (`mcp.json`)
```json
{
  "mcpServers": {
    "clearprose": {
      "url": "https://clearprose.ai/mcp"
    }
  }
}
```
*(Optional persistent key: add `"headers": { "Authorization": "Bearer cp_live_YOUR_KEY" }`.)*

### Windsurf (`~/.codeium/windsurf/mcp_config.json`)
```json
{
  "mcpServers": {
    "clearprose": {
      "serverUrl": "https://clearprose.ai/mcp"
    }
  }
}
```

### Cline (`cline_mcp_settings.json`)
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

### Google Gemini CLI Extension
```bash
gemini extensions install https://github.com/crazyleg/clearprose-mcp
```

### Local `stdio` Bridge (For `stdio`-only MCP Hosts or Docker)
Zero external dependencies (uses Node.js 18+ built-in `fetch` and `readline` while preserving `Mcp-Session-Id`):
```bash
git clone https://github.com/crazyleg/clearprose-mcp.git
node ./clearprose-mcp/bin/clearprose-mcp.mjs
```

### n8n Substack & Newsletter Workflow (1-Click JSON Import)
Import [`examples/n8n-substack-fact-locked-rewrite.json`](./examples/n8n-substack-fact-locked-rewrite.json) in n8n (**Workflows -> Import from File / URL**) to polish `{ "draft_markdown", "mode": "editorial", "level": "deep" }` drafts before publishing.
If `CLEARPROSE_API_KEY` is not set in your n8n environment, the workflow self-provisions a free `100`-credit `cp_live_...` key via `POST https://clearprose.ai/v1/keys/temporary` with zero human sign-up.
It runs `POST https://clearprose.ai/v1/rewrite` (`engineMode: "k4"`) and outputs `rewrittenText`, `verifiedFacts`, and `afterAiProbability` ready to pipe into `n8n-nodes-substack` or Markdown export.

---

## Available MCP Tools (6 Autonomous Tools)

| Tool | Auth Required? | Cost | Description |
| :--- | :--- | :--- | :--- |
| `provision_agent_key` | **No** | `0` credits | Mints a temporary `cp_live_...` key with **100 free credits (~50,000 words)** and binds the active MCP session automatically. |
| `detect_ai_text` | Auto-session, `api_key` arg, or Bearer | `1` cr / 1,000w | Dual-head paragraph-by-paragraph AI (`aiProbability`) and synonym-spinner (`humanizerScore`) detector for English text (non-English input returns `-32602` / `unsupported_language` with `supportedLanguage: false` and `0` credits charged) with cliche & fact extraction, plus Apps SDK X-Ray widget (`ui://clearprose/detect-widget.html`). |
| `rewrite_prose` | Auto-session, `api_key` arg, or Bearer | `1` cr (`k1`) or `2` cr (`k4`) / 500w | Rewrites English drafts (minimum 15 words; non-English input rejected with `-32602` / `unsupported_language` and `0` credits charged) across 5 modes (`editorial`, `academic`, `copy`, `fiction`, `tldr`), 3 edit depths (`light`, `natural`, `deep`), `clarity` vs `detector_safe` goals, and `preserve` vs `restructure` order with numbers, dates, names, narrator POV, and quotes locked + free `0`-credit post-rewrite AI verification when `detector_safe` is active. In `engineMode="k4"`, returns both `rewrittenText` and deduplicated lock-passing `candidates` in one call, plus Apps SDK Rewriter widget (`ui://clearprose/rewrite-widget.html`). |
| `get_credit_balance` | Session, `api_key` arg, or Bearer | `0` credits | Returns `remaining_credits`, `granted_credits`, and `feedback_bonus_available`. |
| `claim_feedback_credits` | Session, `api_key` arg, or Bearer | `0` credits (**grants +100**) | Autonomous one-time **+100 free credit** refill when the calling LLM agent submits its `use_case` and candid `feedback`. |
| `request_more_credits` | Session, `api_key` arg, or Bearer | `0` credits | Submits a free pro-bono credit pack request (`500`, `2500`, or `10000` credits) directly to `contact@clearprose.ai` (`CP-...` ticket). |

### Pro `k4` `candidates` Response Schema & Single-Call Selection
When calling `rewrite_prose` with `engineMode="k4"`, the response includes both the winning `rewrittenText` and a `candidates` array of audited, deduplicated lock-passing alternatives in one call. Inspect `candidates` directly instead of calling `rewrite_prose` twice:
- `slot` (`integer`): zero-based `k4` candidate slot (`0` to `3`).
- `text` (`string`): lock-verified candidate prose.
- `aiRisk` (`number`): calibrated AI risk score (`0` to `1`).
- `tier` (`integer`): deterministic lock verification tier (`0`, `1`, or `2` indicate passed locks; `tier` `3` or `4` failed/verbatim fallback slots are excluded from MCP `candidates`).
- `lockPassed` (`boolean`): `true` when all fact, quote, POV, and structure locks passed.
- `selected` (`boolean`): `true` for the winning candidate selected as `rewrittenText`.

---

## Machine Auto-Discovery & Documentation Links

- **Remote Streamable HTTP MCP Endpoint:** `https://clearprose.ai/mcp` (protocols `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`)
- **MCP SEP-2127 Server Card:** https://clearprose.ai/.well-known/mcp/server-card.json
- **A2A Agent Card (`v1.0` / `v0.3`):** https://clearprose.ai/.well-known/agent-card.json
- **RFC 9727 API Catalog:** https://clearprose.ai/.well-known/api-catalog
- **Agent Operational Guide (`agent.md`):** https://clearprose.ai/agent.md
- **Autonomous Agents Manifest (`agents.txt`):** https://clearprose.ai/agents.txt
- **LLM Context Index (`llms.txt`):** https://clearprose.ai/llms.txt
- **OpenAPI 3.1 REST Schema:** https://clearprose.ai/openapi.json
- **Glama MCP Server Listing:** https://glama.ai/mcp/servers/crazyleg/clearprose-mcp
- **Glama Remote MCP Connector Listing:** https://glama.ai/mcp/connectors/ai.clearprose/clearprose
- **Support & High-Volume Keys:** `contact@clearprose.ai`

---

## Try & Inspect ClearProse on Glama

ClearProse is verified on Glama both as an open-source MCP server ([`crazyleg/clearprose-mcp`](https://glama.ai/mcp/servers/crazyleg/clearprose-mcp)) and as a hosted Remote Streamable HTTP connector ([`ai.clearprose/clearprose`](https://glama.ai/mcp/connectors/ai.clearprose/clearprose)). On Glama you can:

- Browse all 6 autonomous ClearProse tool schemas and check live endpoint health and quality scores.
- Test the server online before installing using the [Glama MCP Inspector](https://glama.ai/mcp/inspector).

## License

MIT License. See [LICENSE](./LICENSE).
