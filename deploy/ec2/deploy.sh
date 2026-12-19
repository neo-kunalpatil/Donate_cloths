#!/usr/bin/env bash
set -euo pipefail

# Build and (re)start Blanket Run on EC2 using PM2.
# Usage: bash deploy/ec2/deploy.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$APP_DIR"

echo "==> Installing dependencies..."
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund --no-package-lock
fi

echo "==> Building frontend (dist/) and server (server.js)..."
npm run build

echo "==> Starting/reloading app with PM2..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> Verifying local health endpoint..."
for i in $(seq 1 10); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null; then
    echo "Health check passed!"
    curl -sS http://127.0.0.1:3000/api/health
    echo
    exit 0
  fi
  sleep 1
done

echo "ERROR: Health check failed. Inspect logs with: pm2 logs blanket-run"
exit 1
