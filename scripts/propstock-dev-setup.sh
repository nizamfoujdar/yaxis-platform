#!/usr/bin/env bash
# Local setup for the Propstock pilot. Run with the local chain already started
# (`cd contracts && npx hardhat node`, or the "chain" entry in .claude/launch.json).
#
#   ./scripts/propstock-dev-setup.sh
#
# 1. Creates backend/.env from .env.example if it is missing (with a generated ops password)
# 2. Applies database/migrations/019_propstock.sql and 020_propstock_venue.sql (idempotent)
# 3. Deploys the network contracts to the local chain
# 4. Creates the dev ops user, seeds one open Rail C offering and one open Rail B auction
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/backend/.env"
DB_NAME="${DB_NAME:-yaxis_proptech}"

if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ROOT/backend/.env.example" "$ENV_FILE"
  sed -i.bak "s#^DATABASE_URL=.*#DATABASE_URL=postgres:///$DB_NAME#" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
  sed -i.bak "s#^JWT_SECRET=.*#JWT_SECRET=$(openssl rand -hex 32)#" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
  echo "PROPSTOCK_DEV_OPS_EMAIL=ops@propstock.local" >> "$ENV_FILE"
  echo "PROPSTOCK_DEV_OPS_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=')" >> "$ENV_FILE"
  echo "Created backend/.env (dev ops login is in PROPSTOCK_DEV_OPS_EMAIL / PROPSTOCK_DEV_OPS_PASSWORD)"
fi

set -a; source "$ENV_FILE"; set +a

echo "Applying Propstock migrations to $DB_NAME"
psql -q -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$ROOT/database/migrations/019_propstock.sql"
psql -q -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$ROOT/database/migrations/020_propstock_venue.sql"

echo "Deploying contracts to ${PROPSTOCK_RPC_URL:-http://127.0.0.1:8545}"
(cd "$ROOT/contracts" && npx hardhat run scripts/deploy.js --network localhost)

if [[ -n "${PROPSTOCK_DEV_OPS_EMAIL:-}" && -n "${PROPSTOCK_DEV_OPS_PASSWORD:-}" ]]; then
  if [[ -z "$(psql -Atq -d "$DB_NAME" -c "SELECT 1 FROM users WHERE email = '$PROPSTOCK_DEV_OPS_EMAIL'")" ]]; then
    (cd "$ROOT/backend" && node scripts/create-admin.js "$PROPSTOCK_DEV_OPS_EMAIL" "$PROPSTOCK_DEV_OPS_PASSWORD" "Propstock Ops")
  fi
fi

echo "Seeding demo offering"
(cd "$ROOT/backend" && node scripts/propstock-seed-demo.js)
echo "Seeding demo Rail B auction"
(cd "$ROOT/backend" && node scripts/propstock-seed-auction.js)
echo "Done. Start the API (backend: npm run dev) and the site (frontend: npm run dev)."
