# Build the React dashboard separately so the runtime image contains only static assets.
FROM node:22-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Install backend production dependencies on the same Debian family as the runtime image.
FROM node:22-bookworm-slim AS backend-deps
WORKDIR /build/backend
COPY backend/package*.json ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/* \
    && npm ci --omit=dev --no-audit --no-fund

# Runtime includes the deployment toolchain. Docker builds use the host Docker socket via Compose.
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    DATA_DIR=/data \
    DB_FILE=/data/autodeployers.db \
    HOME=/home/node

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl gnupg git openssh-client gettext-base docker.io ansible python3 jq \
    && install -m 0755 -d /etc/apt/keyrings \
    && curl -fsSL https://apt.releases.hashicorp.com/gpg | gpg --dearmor -o /etc/apt/keyrings/hashicorp.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/hashicorp.gpg] https://apt.releases.hashicorp.com bookworm main" > /etc/apt/sources.list.d/hashicorp.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends terraform \
    && KUBECTL_VERSION="$(curl -fsSL https://dl.k8s.io/release/stable.txt)" \
    && curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl" \
    && curl -fsSLo /tmp/kubectl.sha256 "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl.sha256" \
    && echo "$(cat /tmp/kubectl.sha256)  /usr/local/bin/kubectl" | sha256sum -c - \
    && chmod 0755 /usr/local/bin/kubectl \
    && rm -rf /var/lib/apt/lists/* /tmp/kubectl.sha256 \
    && mkdir -p /app /data /run/secrets /home/node/.ssh \
    && chown -R node:node /app /data /run/secrets /home/node

WORKDIR /app
COPY --chown=node:node backend/ /app/backend/
COPY --from=backend-deps --chown=node:node /build/backend/node_modules /app/backend/node_modules
COPY --from=frontend-build --chown=node:node /build/frontend/dist /app/frontend/dist
COPY --chown=node:node scripts/ /app/scripts/
COPY --chown=node:node terraform/ /app/terraform/
COPY --chown=node:node ansible/ /app/ansible/
COPY --chown=node:node k8s/ /app/k8s/

RUN chmod +x /app/scripts/*.sh
WORKDIR /app/backend
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
