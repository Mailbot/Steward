# syntax=docker/dockerfile:1
#
# Steward: the game's server, its themes and the glasses app, in one small image.
#
#   docker build -t steward .
#   docker run -d -p 8090:8090 -v steward-data:/data -e OLLAMA_HOST=http://<ollama>:11434 steward
#
# Or the whole thing, Ollama included: docker compose up -d (see README.md).

# 1. The workspace, checked and tested, then built: the glasses app by Vite, the server bundled
#    into one file by esbuild.
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/art/package.json packages/art/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
COPY tools/package.json tools/
RUN npm ci --no-audit --no-fund
# Steward Cloud's address, offered in the app's settings beside your own server (none: not offered).
ARG STEWARD_CLOUD=
ENV VITE_STEWARD_CLOUD=$STEWARD_CLOUD
COPY tsconfig.base.json tsconfig.json vitest.config.ts ./
COPY packages/ packages/
COPY tools/ tools/
COPY themes/ themes/
COPY plugin/ plugin/
RUN npm run typecheck && npm test && npm run build \
 && mkdir -p /out/data/realms /out/data/themes

# 2. Only what runs: Node, the bundle, the built-in themes and the app's files. No shell, not root.
FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
COPY --from=build /src/packages/server/dist/server.mjs /app/server.mjs
COPY --from=build /src/themes /app/themes
COPY --from=build /src/packages/client/dist /app/web
COPY --from=build --chown=65532:65532 /out/data /data
USER 65532:65532
ENV NODE_ENV=production \
    PORT=8090 \
    WEB_ROOT=/app/web \
    STEWARD_DATA=/data \
    STEWARD_THEMES=/data/themes \
    OLLAMA_HOST=http://ollama:11434 \
    STEWARD_MODEL=llama3.2
EXPOSE 8090
# Each theme's realm outlasts every ruler and a restart; custom themes go in /data/themes/<id>/.
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["/nodejs/bin/node", "/app/server.mjs", "--health"]
ENTRYPOINT ["/nodejs/bin/node", "/app/server.mjs"]
