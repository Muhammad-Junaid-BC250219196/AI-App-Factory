FROM node:24-bookworm-slim
WORKDIR /opt/runner
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit
COPY runner/smoke.mjs ./
USER node
ENTRYPOINT ["node","/opt/runner/smoke.mjs"]
