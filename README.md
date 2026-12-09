# Labour Management & Daily Wage System

A workforce management application for small businesses — warehouses, transport companies, cold storages, rice mills, cement depots, fertilizer godowns, and loading/unloading contractors.

Workers are paid **daily wages based on quantity of work** (tons loaded/unloaded), not fixed salaries.

## Tech Stack

- **Frontend**: React, Tailwind CSS, React Query
- **Backend**: Node.js, Express.js, TypeScript
- **Database**: MySQL 8 (TiDB Cloud Serverless compatible)
- **Auth**: JWT + Bcrypt

## Getting Started

### Prerequisites

- Node.js >= 18
- MySQL >= 8 (or a TiDB Cloud Serverless cluster)

### Server Setup

```bash
cd server
cp .env.example .env
# Edit .env with your database credentials (DATABASE_URL)
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

### Client Setup

```bash
cd client
npm install
npm run dev
```

Create `client/.env.local` if your API does not run on `http://localhost:5000/api`:

```env
VITE_API_URL=http://localhost:5000/api
```

> `VITE_API_URL` is injected at build time, so restart the dev server (or
> redeploy) after changing it.

## Deployment

- **Frontend (Vercel)**: Root Directory `client`, framework preset Vite,
  output `dist`. Set `VITE_API_URL` to the deployed API, e.g.
  `https://your-api.onrender.com/api`. `client/vercel.json` provides the SPA
  rewrite so deep links work.
- **Backend (Render)**: Root Directory `server`, build
  `npm ci --include=dev && npm run build` (dev dependencies are required for
  `tsc`), start `npm start`, health check `/api/health`. Set `DATABASE_URL`,
  `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN` (the Vercel URL), and
  `NODE_ENV=production`.
- **Database**: Run `npm run db:migrate` (and optionally `db:seed`) once
  against the hosted database before the first API deploy.

## Project Structure

```
├── client/          # React frontend
├── server/          # Express backend
│   ├── database/    # SQL migrations & seed script
│   └── src/
│       ├── config/
│       ├── middleware/
│       ├── modules/
│       └── utils/
└── README.md
```

## License

Private - All rights reserved.
