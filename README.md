# Y-AXIS Platform — v2 (yaxisventures.in)

Unified platform for Y-AXIS Ventures: channel partner, real estate services, land aggregation, and JD/JV facilitation — serving resident Indian and NRI clients. Monorepo: React/Vite frontend, Node/Express API, PostgreSQL, PM2 + nginx deployment for EC2.

```
yaxis-platform/
├── frontend/     React 18 + Vite + TypeScript + Tailwind (Heritage Ink & Gold theme)
├── backend/      Express API (ESM) — rates, projects, leads, progress
├── database/     schema.sql — full PostgreSQL schema + seed data
└── deploy/       PM2 ecosystem, rsync deploy script, nginx sample
```

## Local setup (Mac)

### 1. Database
```bash
brew install postgresql@16 && brew services start postgresql@16   # if not installed
createdb yaxis_proptech
psql -d yaxis_proptech -f database/schema.sql
psql -d yaxis_proptech -f database/migrations/002_verticals.sql
```

### 2. Backend
```bash
cd backend
cp .env.example .env        # edit DATABASE_URL if your PG user differs
npm install
npm run dev                 # → http://localhost:4000/api/health
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev                 # → http://localhost:5173  (proxies /api → :4000)
```

## API endpoints (v1)

| Method | Path                        | Purpose                                   |
|--------|-----------------------------|-------------------------------------------|
| GET    | /api/health                 | Service + DB status                       |
| GET    | /api/rates                  | FX rates (DB-cached, client fallback)     |
| GET    | /api/projects[?market=]     | Active RERA-verified projects             |
| GET    | /api/projects/:id           | Project detail + developer scorecard      |
| POST   | /api/auth/login             | Email + password → JWT (12h)              |
| GET    | /api/auth/me                | Current session info (JWT)                |
| POST   | /api/leads                  | Enquiry capture (wired to site form)      |
| GET    | /api/leads                  | List leads (admin/staff JWT)              |
| GET    | /api/progress/unit/:unitId  | Latest construction progress per stage    |
| POST   | /api/progress               | Staff progress update (admin/staff JWT)   |
| GET    | /api/services[?audience=]   | Services catalogue (resident/nri filtered)|
| POST   | /api/services/request       | Service request → lead + request          |
| GET    | /api/land/teasers           | Gated land-bank teaser cards              |
| POST   | /api/land/intake            | Landowner parcel registration             |
| GET    | /api/jv/mandates            | Active developer mandates                 |
| GET    | /api/jv/deals               | JD/JV pipeline (admin/staff JWT)          |
| POST   | /api/jv/deals/:id/stage     | Move deal stage (admin/staff JWT)         |

## Propstock (tokenisation pilot, Rail C)

Fractional ownership of income property through private SPV placements, with units recorded as
permissioned security tokens. Design: [architecture](docs/architecture/PROPSTOCK_ARCHITECTURE.md)
and [tokenisation methodology](docs/architecture/TOKENISATION_METHODOLOGY.md).

```
contracts/                 Solidity (Hardhat): identity registry, modular compliance, token, evidence anchor
backend/src/propstock/     ledger, compliance packs, evidence, chain gateway/indexer, identity,
                           treasury, origination, issuance, distributions, bulletin board
backend/src/routes/propstock.js   /api/propstock (investor + ops)
frontend/src/pages/invest/ /invest, /invest/offerings/:id, /invest/account, /invest/marketplace
frontend/src/pages/PropstockOps.tsx   /propstock-ops
database/migrations/019_propstock.sql
```

Run it locally:

1. Start the chain: `cd contracts && npm install && npx hardhat node`
2. In another terminal: `./scripts/propstock-dev-setup.sh`. It creates `backend/.env` if it is
   missing (with a generated dev ops login), applies migration 019, deploys the contracts,
   and seeds one open demo offering.
3. Start the API (`cd backend && npm run dev`) and the site (`cd frontend && npm run dev`).
   If another checkout already uses port 4000, run the API with `PORT=4100` and the site with
   `VITE_API_TARGET=http://localhost:4100`.
4. Open `/invest` to register as an investor, and `/propstock-ops` to sign in as ops with
   `PROPSTOCK_DEV_OPS_EMAIL` / `PROPSTOCK_DEV_OPS_PASSWORD` from `backend/.env`.

Tests: `cd contracts && npx hardhat test` (17) and `cd backend && npm test` (22, including an
end-to-end flow against its own Hardhat node on port 8546). Backend tests need a disposable
database with all migrations applied, named `yaxis_propstock_test` by default:

```bash
createdb yaxis_propstock_test
for f in database/schema.sql database/migrations/0*.sql; do psql -q -d yaxis_propstock_test -f "$f"; done
```

Bank, KYC and custody are **simulated** and only run with `PROPSTOCK_SANDBOX=true` outside
production; without it those endpoints refuse with a 503 instead of pretending. The Hardhat
chain is in memory, so restarting it means re-running the setup against a fresh database.

## Deploy (Mac → EC2)

1. One-time on EC2: install Node 20+, PostgreSQL, nginx, PM2; create `/var/www/yaxis-proptech`; apply `database/schema.sql`; copy `backend/.env` manually (never rsync it).
2. Copy `deploy/nginx.conf.sample` into sites-available, enable, certbot.
3. Edit the three variables at the top of `deploy/deploy.sh`, then:
```bash
./deploy/deploy.sh
```

## Admin portal

Create your admin user (once, after the DB is set up):
```bash
cd backend
node scripts/create-admin.js you@yaxisventures.in "YourStrongPassword" "Your Name"
```
Then sign in at **http://localhost:5173/admin** (or yaxisventures.in/admin in production).
Protected endpoints (leads list, progress posting, JV pipeline) now require a JWT from `/api/auth/login`.
Set a long random `JWT_SECRET` in `backend/.env` before deploying.

## Before going to production — honest checklist

- [ ] **Live FX**: `fx_rates` table is seeded with static demo values. Wire a daily cron to a rates API and UPDATE the table.
- [ ] **Rate limiting** on `POST /api/leads` (express-rate-limit) to stop form spam.
- [ ] **Concierge pricing** (₹24,000/yr) is a placeholder — set your real number.
- [ ] Ticker claims (e.g., NRI purchase-share stat) — verify before publishing.
- [ ] Backups: pg_dump cron for the EC2 database.
- [ ] Replace demo projects (slugs `serene-lakefront-*`, `axis-park-*`, `whitefield-*`) with real inventory.
- [ ] Set the real WhatsApp number in `ProjectShowcase.tsx` (currently a placeholder).
- [ ] Domain cutover: point yaxisventures.in A record to EC2, update nginx `server_name`, run certbot.
