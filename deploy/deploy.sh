#!/usr/bin/env bash
# ============================================
# Y-AXIS Proptech — Mac → EC2 deploy via rsync
# Usage: ./deploy.sh
# ============================================
set -euo pipefail

# ---- EDIT THESE ----
EC2_HOST="ubuntu@YOUR_EC2_IP"
SSH_KEY="$HOME/.ssh/your-key.pem"
REMOTE_DIR="/var/www/yaxis-proptech"
# --------------------

echo "▸ Building frontend…"
( cd "$(dirname "$0")/../frontend" && npm run build )

echo "▸ Syncing frontend dist…"
rsync -avz --delete -e "ssh -i $SSH_KEY" \
  "$(dirname "$0")/../frontend/dist/" \
  "$EC2_HOST:$REMOTE_DIR/frontend-dist/"

echo "▸ Syncing backend (excluding node_modules & .env)…"
rsync -avz --delete -e "ssh -i $SSH_KEY" \
  --exclude node_modules --exclude .env \
  "$(dirname "$0")/../backend/" \
  "$EC2_HOST:$REMOTE_DIR/backend/"

echo "▸ Installing deps & restarting PM2 on server…"
ssh -i "$SSH_KEY" "$EC2_HOST" \
  "cd $REMOTE_DIR/backend && npm install --omit=dev && pm2 restart yaxis-proptech-api || pm2 start $REMOTE_DIR/deploy/ecosystem.config.cjs"

echo "✓ Deployed."
