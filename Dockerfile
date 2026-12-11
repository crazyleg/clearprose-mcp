FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY bin ./bin

ENV CLEARPROSE_MCP_URL="https://clearprose.ai/mcp"

ENTRYPOINT ["node", "bin/clearprose-mcp.mjs"]
