# Qelto Lyne

Premium queue management for salons and experience centers.

---

## Quick Start

```bash
npm install && cd server && npm install && cd ..
# edit server/.env with your DB credentials
cd server && npx prisma db push && cd ..
npm run dev
```
- Frontend → http://localhost:5173
- Backend  → http://localhost:3001
- Master   → http://localhost:5173/qelto/master/login

---

## Environment (`server/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection (use port 6543 + `?pgbouncer=true&connection_limit=1` for Supabase) |
| `DIRECT_URL` | Direct DB (port 5432 for Supabase, same as DATABASE_URL for local) |
| `JWT_SECRET` | Random 64-char string — change in production |
| `MASTER_ADMIN_USER` | Master portal username |
| `MASTER_ADMIN_PASS` | Master portal password |
| `PORT` | Server port (default 3001) |
| `CORS_ORIGIN` | `*` for dev, your domain for prod |

---

## Deploy to Render (free tier)

1. Push to GitHub
2. Render → New Web Service → connect repo
3. Build: `npm run build` | Start: `npm start`
4. Add env vars in Render dashboard
5. Health check: `/api/health`

## Database — Supabase (free tier)

Settings → Database → Connection string:
- **DATABASE_URL** = Transaction mode port 6543 + `?pgbouncer=true&connection_limit=1`
- **DIRECT_URL** = Session mode port 5432

After setting credentials: `cd server && npx prisma db push`

---

## Architecture

```
Browser → Express (Render) → Prisma → PostgreSQL (Supabase)
              └─ Socket.io (real-time queue)
              └─ Static /dist (React SPA)
```
