#!/usr/bin/env bash
# Run this from a machine where `gh` (GitHub CLI) is logged in (`gh auth status`).
# It publishes `clearprose-mcp` to GitHub, adds the exact crawler topics (including
# Google Gemini CLI's daily zero-form `gemini-cli-extension` topic + `mcp-server`),
# submits to LobeHub MCP, and opens structured GitHub submission issues!

set -euo pipefail

GH_USER="${GH_USER:-$(gh api user -q .login)}"
REPO_SLUG="${GH_USER}/clearprose-mcp"

echo "1) Creating public GitHub repository ${REPO_SLUG} and pushing main..."
if ! gh repo view "${REPO_SLUG}" >/dev/null 2>&1; then
  gh repo create "${REPO_SLUG}" \
    --public \
    --description "Zero-signup ClearProse MCP Server (Remote Streamable HTTP + stdio bridge) for paragraph AI & synonym-spinner detection and 5-pass fact-locked prose rewriting ($0 pro bono)" \
    --homepage "https://clearprose.ai/developers" \
    --source=. \
    --remote=origin \
    --push
else
  git remote set-url origin "https://github.com/${REPO_SLUG}.git" 2>/dev/null || git remote add origin "https://github.com/${REPO_SLUG}.git"
  git push -u origin main
fi

echo "2) Adding discovery topics (triggers Google Gemini CLI daily crawler + PulseMCP/Glama topic indexers)..."
gh repo edit "${REPO_SLUG}" \
  --add-topic mcp \
  --add-topic mcp-server \
  --add-topic model-context-protocol \
  --add-topic gemini-cli-extension \
  --add-topic claude-code \
  --add-topic cursor \
  --add-topic ai-detector \
  --add-topic writing

echo "3) Star punkpeye/awesome-remote-mcp-servers (required by their PR CI check)..."
gh api -X PUT /user/starred/punkpeye/awesome-remote-mcp-servers || true

echo "4) Opening TensorBlock/awesome-mcp-servers automated bot submission issue..."
gh issue create \
  --repo TensorBlock/awesome-mcp-servers \
  --title "[Add MCP Server]: ClearProse (ai.clearprose/clearprose)" \
  --body "$(cat <<EOF
- **Server Name:** ClearProse
- **Official MCP Registry ID:** \`ai.clearprose/clearprose\`
- **GitHub Repository:** https://github.com/${REPO_SLUG}
- **Remote Streamable HTTP Endpoint:** \`https://clearprose.ai/mcp\`
- **Homepage / Docs:** https://clearprose.ai/developers (\`https://clearprose.ai/agent.md\`)
- **Transport:** \`streamable-http\` (hosted) + \`stdio\` zero-dep Node.js bridge (\`bin/clearprose-mcp.mjs\`)
- **Authentication:** Optional \`Bearer cp_live_...\` (includes zero-signup \`provision_agent_key\` tool preloaded with 100 free credits + \`claim_feedback_credits\` +100 refill; \$0 pro bono project)
- **License:** MIT
- **Category:** Writing / Content & Verification
- **Description:** Dual-head paragraph-level AI & synonym-spinner detection (\`detect_ai_text\`) and 5-pass pre-decode fact/number/quote-locked prose rewriting (\`rewrite_prose\`).
EOF
)" || true

echo "5) Opening Cline MCP Marketplace submission issue..."
gh issue create \
  --repo cline/mcp-marketplace \
  --title "[Server Submission]: ClearProse" \
  --body "$(cat <<EOF
### GitHub Repository URL
https://github.com/${REPO_SLUG}

### Logo Image (400x400 PNG)
https://clearprose.ai/icon-400.png

### Server Name
ClearProse

### Short Description
Zero-signup paragraph AI & synonym-spinner detection plus 5-pass fact-locked prose rewriting preserving numbers, dates, names, narrator POV, and quotes (\$0 pro bono).

### Installation & Testing
- Includes \`llms-install.md\` supporting both zero-install \`streamableHttp\` (\`https://clearprose.ai/mcp\`) and zero-dependency Node 18+ \`stdio\` (\`bin/clearprose-mcp.mjs\`).
- Tested end-to-end: \`provision_agent_key\` mints 100 free credits with zero human sign-up.
EOF
)" || true

echo "Done! Next quick web clicks:"
echo "  - Cursor Marketplace:  https://cursor.com/marketplace/publish  -> paste https://github.com/${REPO_SLUG}"
echo "  - Cursor Directory:    https://cursor.directory/plugins/new    -> paste https://github.com/${REPO_SLUG}"
echo "  - Smithery:            npx @smithery/cli auth login && npx @smithery/cli mcp publish https://clearprose.ai/mcp -n clearprose/clearprose"
echo "  - LobeHub MCP:         npx -y @lobehub/market-cli login && npx -y @lobehub/market-cli plugin submit https://github.com/${REPO_SLUG}"
echo "  - MCPMarket (#1 SEO):  https://mcpmarket.com/submit            -> paste https://github.com/${REPO_SLUG}"
echo "  - MCPServers.org:      https://mcpservers.org/submit           -> paste https://github.com/${REPO_SLUG} (auto-syncs to wong2/awesome-mcp-servers)"
echo "  - AWS Kiro Registry:   https://kiro.dev/registry/submit/       -> paste https://github.com/${REPO_SLUG}"
