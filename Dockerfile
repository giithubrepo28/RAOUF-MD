# RAOUF-MD image — Node 20, production dependencies only.
# sharp ships prebuilt native binaries, so no system build tools are needed.
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .

# The WhatsApp session lives in auth_info/ at runtime. Mount it as a volume
# (or bind-mount a host folder) so the QR scan survives container restarts.
# Example: docker run -v raouf-auth:/app/auth_info ...
ENV NODE_ENV=production

CMD ["node", "index.js"]
