FROM node:26.15.1-trixie-slim

# Claude Code is a development tool here. It is not part of the app.
ARG CLAUDE_CODE_VERSION=2.1.352

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates curl gh git jq less postgresql-client procps \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
  && npm cache clean --force

# Create the mount points as "node" so that new volumes get the right owner.
RUN install -d -o node -g node \
    /home/node/.claude /home/node/.config /home/node/.config/gh

ENV LANG=C.UTF-8

USER node
