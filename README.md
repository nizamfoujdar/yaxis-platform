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
for f in database/migrations/*.sql; do psql -d yaxis_proptech -v ON_ERROR_STOP=1 -f "$f"; done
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

### 4. Tests
```bash
cd backend
npm test                    # rebuilds yaxis_proptech_test, then runs test/*.test.js
```
`npm test` rebuilds a separate database, `yaxis_proptech_test`, from `schema.sql` plus every migration, so your dev data is never touched (the reset script refuses any database whose name doesn't end in `_test`). Settings come from `backend/test/test.env`: emails go to an in-memory outbox, uploads to `backend/test/.private-uploads/`, and the AI concierge runs against a local mock of the Anthropic API — nothing leaves your machine. GitHub Actions runs the same suite, plus the frontend typecheck and build, on every push to `main` and every pull request (`.github/workflows/ci.yml`).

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
