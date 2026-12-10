# TrackLabours — Labour Management & Daily Wage System

A full-stack workforce and daily-wage management system for operations that pay by **output, not salary** — warehouses, transport companies, cold storages, rice mills, cement depots, fertilizer godowns, and loading/unloading contractors.

Record who worked, on which product, for how many tons, at which rate — then settle wages from a single, auditable source of truth.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5%2F6-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06b6d4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479a1?logo=mysql&logoColor=white)
![License](https://img.shields.io/badge/license-Private-lightgrey)

## Live

| Service | URL |
| --- | --- |
| Web app | [https://labour-management-system-typescript-1.onrender.com](https://labour-management-system-typescript-1.onrender.com) |
| API | [https://labour-management-system-typescript.onrender.com/api](https://labour-management-system-typescript.onrender.com/api) |
| API health check | [https://labour-management-system-typescript.onrender.com/api/health](https://labour-management-system-typescript.onrender.com/api/health) |

> Both run on Render's free tier, so the API sleeps when idle. The first request after a quiet spell can take ~30 seconds while the instance wakes up.

## Contents

- [Why this exists](#why-this-exists)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Initial admin account](#initial-admin-account)
- [Roles & permissions](#roles--permissions)
- [API reference](#api-reference)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [License](#license)

## Why this exists

Daily-wage labour is usually tracked in a notebook: a supervisor writes the worker's name, the product, the tonnage, and a running tally of advances. At settlement time the numbers have to be reconstructed from memory, disputes are common, and nobody can prove what happened last month.

TrackLabours replaces the notebook with a small, opinionated system:

- **Work is measured, not assumed.** Every entry records product, tonnage, rate, and partition, so the payable amount is derived — never typed in by hand.
- **Rates are historical.** Changing a product's rate never rewrites past entries; each work entry keeps the rate that was active on that date.
- **Money movement is traceable.** Settlements, part payments, and extra payments for outside persons all land in the same ledger, and every alteration is written to an audit trail.
- **Access follows responsibility.** Admins manage money and accounts, managers run day-to-day operations, employees see only their own record.

## Features

### Operations

- **Worker directory** — create, edit, deactivate, and delete workers; each worker can hold **one or both roles** (Production, Loading), with alphabetical listing and role filtering that matches every worker who holds that role.
- **Products & rate history** — define products (and the units they are paid per ton), set a new rate with an effective date, and view the full change history instead of overwriting the old value.
- **Attendance** — mark a single worker or an entire crew in one submit, with per-day summaries and per-worker history.
- **Work entries** — record tonnage against a product and rate; every entry is tagged with the role it was performed under, so a Production worker who does Loading work is paid in the Loading ledger. Bulk mode splits an equal tonnage across several selected workers while keeping one auditable entry per worker.
- **Extra payments** — one-off payments to workers or outside persons who are not in the directory (e.g. a casual driver), fully editable and removable.

### Money

- **Worker ledger** — earnings split by role (Production vs Loading) plus the combined total; advances and settled amounts in one place with a live balance; payouts record method (`CASH`, `UPI`, `BANK`), reference, and remarks.
- **Pending settlements** — see who is owed what, filtered by period and partition.
- **Part payments** — settle a portion of a balance and keep the remainder outstanding.
- **Payment history** — every payout is attached to the worker, the date, and the person who recorded it.

### Insight & control

- **Dashboard** — today's attendance (present/absent), tonnage and earnings, pending payables, and recent work activity at a glance.
- **Reports** — worker summary, attendance report, and rate history, restricted to Admin and Manager.
- **Audit log** — every state-changing API request (`POST`/`PUT`/`PATCH`/`DELETE`) is recorded with actor, action, entity, route, and timestamp (secrets are stripped); visible to Admins only.
- **Account management** — Admins create Manager/Employee accounts and activate or deactivate them without deleting history.
- **Session handling** — JWT access tokens, a refresh endpoint on the API, automatic 401 handling, and a corrupt-session guard so a bad `localStorage` value can never blank the app.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| UI | React 19 + TypeScript | Component model with types across the whole surface |
| Build | Vite 8 | Fast dev server, small production bundles |
| Styling | Tailwind CSS 3 + `lucide-react` | Utility-first layout, consistent icon set |
| Routing | React Router 7 | Nested layouts and protected routes |
| Data | TanStack Query 5 + Axios | Cache invalidation after mutations, request interceptors for auth |
| API | Express 4 + TypeScript | Small, explicit route modules per domain |
| Validation | Zod | Schemas shared by every write endpoint |
| Database | MySQL 8 / TiDB Cloud Serverless | Relational integrity for ledger-style data |
| Auth | JWT + bcrypt | Stateless access tokens, hashed passwords |
| Hardening | Helmet, CORS allow-list, centralized error handler | Sensible production defaults |
| Hosting | Render (API + static app) · Vercel (alternative) | Free-tier friendly, simple CI from Git |

## Architecture

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| C[React SPA<br/>Vite build]
    C -->|Axios + Bearer JWT<br/>VITE_API_URL| A[Express API<br/>/api/*]
    A --> Z[Zod validation]
    A --> M[MySQL / TiDB]
    A --> L[Audit log middleware]
    A --> R[Role guard<br/>ADMIN · MANAGER · EMPLOYEE]
```

The API is stateless: the client sends `Authorization: Bearer <token>` on every request, and the server derives the actor from the token. There are no server sessions and no cookies required.

## Project structure

```
.
├── client/                  # React SPA
│   ├── public/              # Static assets
│   ├── src/
│   │   ├── components/      # Layout, UI primitives, error boundary
│   │   ├── lib/             # Axios instance, storage helpers, utils
│   │   └── pages/           # auth, dashboard, workers, work, payments, ...
│   ├── vercel.json          # SPA rewrites + cache headers (Vercel only)
│   └── vite.config.ts
├── server/                  # Express API
│   ├── database/
│   │   ├── migrations/      # 001…005 schema changes
│   │   ├── migrate.ts       # Migration runner
│   │   └── seed.ts          # Demo admin, workers, products, rates
│   └── src/
│       ├── config/          # Env loading, DB connection
│       ├── middleware/      # auth, roleGuard, validate, errorHandler
│       ├── modules/         # auth, workers, rates, attendance, work,
│       │                    # payments, extras, dashboard, reports, logs
│       └── utils/           # Response helpers, logger
└── README.md
```

## Getting started

### Prerequisites

- **Node.js 20.19+ or 22.12+** (required by Vite 8; Node 22 LTS recommended)
- **MySQL 8** locally, or a **TiDB Cloud Serverless** cluster
- npm 10+

### 1. Clone

```bash
git clone https://github.com/krishnakantp002/Labour-Management-System-Typescript.git
cd Labour-Management-System-Typescript
```

### 2. Backend

```bash
cd server
cp .env.example .env          # then edit DATABASE_URL, JWT secrets
npm install
npm run db:migrate            # applies migrations 001–005
npm run db:seed               # demo admin + sample data (optional)
npm run dev                   # http://localhost:5000
```

Verify it is up:

```bash
curl http://localhost:5000/api/health
```

### 3. Frontend

```bash
cd client
npm install
npm run dev                   # http://localhost:3000
```

Point the app at your API by creating `client/.env.local`:

```env
VITE_API_URL=http://localhost:5000/api
```

> `VITE_API_URL` is inlined by Vite **at build time**. Restart the dev server after changing it, and set it before building for production.

## Environment variables

### `server/.env`

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `PORT` | no | `5000` | Render injects its own port |
| `NODE_ENV` | yes (prod) | `development` | Set to `production` on Render |
| `DATABASE_URL` | **yes** | — | `mysql://user:pass@host:3306/labour_management` |
| `DB_SSL` | no | auto | TLS is enabled automatically for non-local hosts |
| `DB_CA_PATH` | no | — | Path to a CA bundle if your provider requires one |
| `DB_CONNECTION_LIMIT` | no | `5` | Keep low on serverless MySQL |
| `JWT_SECRET` | **yes** | insecure fallback | Use a 32+ character random string |
| `JWT_EXPIRES_IN` | no | `7d` | Access token lifetime |
| `JWT_REFRESH_SECRET` | yes (prod) | insecure fallback | Separate secret from `JWT_SECRET` |
| `JWT_REFRESH_EXPIRES_IN` | no | `30d` | Refresh token lifetime |
| `CORS_ORIGIN` | **yes** | `http://localhost:5173` | Comma-separated list of allowed frontend origins |
| `CLOUDINARY_*` | no | — | Reserved; not used by the current build |

### `client/.env.local`

| Variable | Required | Example |
| --- | --- | --- |
| `VITE_API_URL` | **yes** | `https://labour-management-system-typescript.onrender.com/api` |

All backend responses use one envelope:

```json
{ "success": true, "message": "Success", "data": { } }
```

Errors return `{ "success": false, "message": "...", "errors": { } }`.

## Initial admin account

`npm run db:seed` creates the first `ADMIN` account together with sample workers, products, and rates. The seed script defines the starting email and password locally — open `server/database/seed.ts` to see them, and change the password on first sign-in.

> Never run the seed against a database holding real data, and never commit real credentials to this repository.

## Roles & permissions

| Capability | ADMIN | MANAGER | EMPLOYEE |
| --- | :---: | :---: | :---: |
| Dashboard & reports | ✅ | ✅ | — |
| Workers: view/create/edit | ✅ | ✅ | — |
| Workers: activate/deactivate/delete | ✅ | — | — |
| Products & rates: view | ✅ | ✅ | — |
| Products & rates: create/change | ✅ | — | — |
| Attendance: mark / bulk mark | ✅ | ✅ | — |
| Work entries: create / bulk create | ✅ | ✅ | — |
| Work entries: delete | ✅ | — | — |
| Payments: record & list | ✅ | ✅ | — |
| Extra payments: CRUD | ✅ | ✅ | — |
| Own earnings, attendance, payments | ✅ | ✅ | ✅ |
| User management (create, deactivate) | ✅ | — | — |
| Audit log | ✅ | — | — |

## API reference

Base URL: `https://<api-host>/api` · Auth: `Authorization: Bearer <token>`

### Public

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness probe (used by Render) |
| `POST` | `/auth/login` | Exchange email + password for tokens |
| `POST` | `/auth/refresh` | Exchange a refresh token for a new access token |

### Auth & accounts

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/auth/me` | any | Current user profile |
| `PUT` | `/auth/change-password` | any | Change own password |
| `GET` | `/auth/users` | Admin | List all accounts |
| `POST` | `/auth/register` | Admin | Create Manager/Employee account |
| `PATCH` | `/auth/users/:id/status` | Admin | Activate / deactivate account |

### Workers

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/workers` | Admin, Manager | List workers (alphabetical, partition-aware) |
| `POST` | `/workers` | Admin, Manager | Create worker |
| `GET` | `/workers/:id` | Admin, Manager | Worker detail |
| `PUT` | `/workers/:id` | Admin, Manager | Edit worker |
| `PATCH` | `/workers/:id/status` | Admin | Activate / deactivate |
| `DELETE` | `/workers/:id` | Admin | Delete worker |

`POST /workers` and `PUT /workers/:id` accept `partitionTypes`, e.g. `["PRODUCTION", "LOADING"]`. A worker holding both roles appears under both tabs in Work Entry and their wages are split by role.

### Products & rates

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/rates/products` | Admin, Manager | Products with current rate |
| `POST` | `/rates/products` | Admin | Create product |
| `PUT` | `/rates/products/:id` | Admin | Rename / edit product |
| `DELETE` | `/rates/products/:id` | Admin | Remove product |
| `GET` | `/rates/current` | Admin, Manager | Current rate per product |
| `GET` | `/rates/history` | Admin, Manager | Full rate change history |
| `POST` | `/rates` | Admin | Set a new effective rate |

### Attendance

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/attendance/today` | Admin, Manager | Today's summary |
| `POST` | `/attendance` | Admin, Manager | Mark one worker |
| `POST` | `/attendance/bulk` | Admin, Manager | Mark a crew |
| `GET` | `/attendance` | Admin, Manager | List records |
| `PUT` | `/attendance/:id` | Admin, Manager | Correct a record |
| `GET` | `/attendance/worker/:workerId` | Admin, Manager, Employee (own) | Per-worker history |

### Work entries

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/work` | Admin, Manager | List entries |
| `POST` | `/work` | Admin, Manager | Record one entry |
| `POST` | `/work/bulk` | Admin, Manager | Record an equal split across workers |
| `GET` | `/work/daily` | Admin, Manager | Daily aggregate |
| `GET` | `/work/:id` | Admin, Manager | Single entry |
| `GET` | `/work/worker/:workerId` | Admin, Manager, Employee (own) | Worker earnings |
| `DELETE` | `/work/:id` | Admin | Delete entry |

`POST /work` and `POST /work/bulk` accept an optional `partitionType` (`PRODUCTION` | `LOADING`). The value is stored on each created entry and defaults to the worker's primary role when omitted. Worker earnings are returned split by role under `byPartition`.

### Payments & extras

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/payments/pending` | Admin, Manager | Outstanding balances |
| `POST` | `/payments` | Admin, Manager | Record a payout |
| `GET` | `/payments` | Admin, Manager | List payouts |
| `GET` | `/payments/:id` | Admin, Manager | Single payout |
| `DELETE` | `/payments/:id` | Admin, Manager | Void a payout |
| `GET` | `/payments/worker/:workerId` | Admin, Manager, Employee (own) | Ledger + balance |
| `GET` | `/extras` | Admin, Manager | List extra payments |
| `POST` | `/extras` | Admin, Manager | Create extra payment |
| `GET` | `/extras/:id` | Admin, Manager | Single extra payment |
| `PUT` | `/extras/:id` | Admin, Manager | Edit extra payment |
| `DELETE` | `/extras/:id` | Admin, Manager | Delete extra payment |

### Reporting & audit

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/dashboard/stats` | Admin, Manager | Headline metrics |
| `GET` | `/reports/worker-summary` | Admin, Manager | Earnings per worker |
| `GET` | `/reports/attendance` | Admin, Manager | Attendance over a range |
| `GET` | `/reports/rates` | Admin, Manager | Rate history report |
| `GET` | `/logs` | Admin | Audit trail with search + pagination |

## Deployment

Both services deploy from Git. The production branch is `deploy`, kept in sync with `main`:

```bash
git checkout main && git pull
git checkout deploy && git merge --ff-only main
git push origin main deploy
```

### API — Render Web Service

| Setting | Value |
| --- | --- |
| Root directory | `server` |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Environment | `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN` |

`--include=dev` is required because `tsc` and `tsc-alias` live in `devDependencies`.

Run the migrations once against the hosted database before the first deploy:

```bash
cd server
DATABASE_URL="mysql://..." npm run db:migrate
```

### Web app — Render Static Site

| Setting | Value |
| --- | --- |
| Root directory | `client` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Environment | `VITE_API_URL=https://<api-host>/api` |

**Add a rewrite rule** under *Redirects/Rewrites*:

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | **Rewrite** (not Redirect) |

This is required for any client-side route (`/dashboard`, `/workers`, …). Without it, a page refresh returns Render's `404 Not Found`, because the browser asks for a file that only exists inside the JS bundle. `client/vercel.json` is **Vercel-only** and has no effect on Render.

Because `VITE_API_URL` is baked in at build time, changing it requires *Clear build cache & deploy*.

### Web app — Vercel (alternative)

| Setting | Value |
| --- | --- |
| Root directory | `client` |
| Framework | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment | `VITE_API_URL=https://<api-host>/api` |

`client/vercel.json` already rewrites deep links to `index.html` and sets long-lived caching for hashed assets while keeping `index.html` uncached.

### Cross-origin checklist

- `CORS_ORIGIN` on the API must list the **exact** frontend origin(s), e.g. `https://app.onrender.com` — no trailing slash, comma-separated for multiple.
- `VITE_API_URL` must include the `/api` suffix and must have been set **before** the frontend build.
- If you use a custom domain on both sides, update both values and redeploy the frontend.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Page is blank and shows **Not Found** after refresh | Static host has no SPA rewrite | Add `/*` → `/index.html` as a **Rewrite** on Render (or deploy to Vercel) |
| Blank white page, console shows failed requests | `VITE_API_URL` missing or pointing at `localhost` | Set it in the host's environment, clear build cache, redeploy |
| Everything is fine until you log in, then a redirect loop | `CORS_ORIGIN` mismatch, or the API returns 401 | Add the exact frontend origin; check `JWT_SECRET` is stable across deploys |
| API takes ~30 s to answer | Render free tier spun the service down | Expected on free plan; the first request is a cold start |
| `ER_ACCESS_DENIED` / TLS errors to the database | Wrong credentials or TLS requirement | Percent-encode special characters in `DATABASE_URL`; for non-local hosts leave `DB_SSL` on auto |
| `tsc: not found` during a Render build | Dev dependencies skipped | Use `npm ci --include=dev && npm run build` |
| Login response incomplete | Old cached bundle hitting a different API | Clear build cache, verify `VITE_API_URL`, hard-reload |

## Roadmap

- [ ] Worker self-service portal (own earnings, attendance, payment history)
- [ ] CSV / PDF export for settlements and monthly reports
- [ ] Partition-level rate overrides
- [ ] Offline-tolerant work entry on flaky site connectivity
- [ ] Automated database backups and restore drill

## License

Private — all rights reserved. Not licensed for redistribution or reuse without permission.
