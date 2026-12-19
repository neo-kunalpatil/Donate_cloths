#!/usr/bin/env bash
set -euo pipefail

# One-time setup script for Ubuntu 22.04 / 24.04 EC2 instance.
# Usage: bash deploy/ec2/setup.sh [DOMAIN_OR_IP]

DOMAIN_OR_IP="${1:-_}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "==> Updating apt packages and installing Nginx + curl + git..."
sudo apt-get update -y
sudo apt-get install -y curl git nginx

echo "==> Installing Node.js 22 LTS (NodeSource)..."
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> Node version: $(node -v) | npm version: $(npm -v)"

echo "==> Installing PM2 globally..."
sudo npm install -g pm2

echo "==> Configuring Nginx reverse proxy..."
sudo sed "s/YOUR_DOMAIN_OR_EC2_IP/${DOMAIN_OR_IP}/g" \
  "$APP_DIR/deploy/nginx/blanket-run.conf" | sudo tee /etc/nginx/sites-available/blanket-run >/dev/null
sudo ln -sf /etc/nginx/sites-available/blanket-run /etc/nginx/sites-enabled/blanket-run
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx

echo "==> Creating .env if missing..."
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"
  echo "Created $APP_DIR/.env from .env.example — review ORG_NAME and other values before going live."
fi

echo "==> Setup complete! Next, run: bash deploy/ec2/deploy.sh"
