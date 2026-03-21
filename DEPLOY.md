# ☁️ Qelto Lyne — Cloud Deployment (Render.com Free Tier)

## Architecture: Single-Service Deploy

The backend serves the built frontend statically — **one Render service handles everything**.

```
Browser → Render Web Service
              ├── /api/*         → Express backend
              ├── /socket.io     → Socket.io realtime
              └── /*             → React frontend (dist/)
```

No Vercel needed. No CORS issues. Socket.io works natively.

---

## Capacity on Free Tier

| Metric | Supabase Free | Expected (1000 shops) | Status |
|--------|--------------|----------------------|--------|
| DB Storage | 500MB | ~50MB | ✅ Safe |
| DB Bandwidth | 2GB/month | ~300MB | ✅ Safe |
| Realtime Connections | 200 | ~30-60 peak | ✅ Safe |
| Render RAM | 512MB | ~200MB | ✅ Safe |
| Render CPU | 0.1 vCPU | Burst-safe for API | ✅ Safe |

> 1000 shops × 20 bookings/day avg = 20,000 requests/day = ~14 req/min. Easily handled.

---

## Step 1: Push to GitHub

```bash
cd /home/dit/Desktop/qeltowait/qeltowait
git init && git add . && git commit -m "deploy"
# Create repo at github.com, then:
git remote add origin https://github.com/YOUR/repo.git
git push -u origin main
```

---

## Step 2: Deploy on Render.com

1. Go to **[render.com](https://render.com)** → New → **Web Service**
2. Connect GitHub → select your repo
3. Configure:

| Setting | Value |
|---------|-------|
| Root Directory | *(leave blank)* |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |
| Instance Type | **Free** |
| Node Version | `20.x` |

4. **Environment Variables** — add all of these:

| Key | Value |
|-----|-------|
| `DATABASE_URL` | `postgresql://postgres.unarsbnqapolesigmajg:login2dit007@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true` |
| `DIRECT_URL` | `postgresql://postgres.unarsbnqapolesigmajg:login2dit007@aws-0-ap-south-1.pooler.supabase.com:5432/postgres` |
| `JWT_SECRET` | *(any long random string, e.g. 64 chars)* |
| `MASTER_ADMIN_USER` | `qeltomaster` |
| `MASTER_ADMIN_PASS` | `qeltopassword` |
| `NODE_ENV` | `production` |

5. Click **Create Web Service** — deploy takes ~3 minutes.

Your app will be live at: `https://your-service-name.onrender.com`

---

## Step 3: Keep it Alive (Prevent Sleep)

Render free tier sleeps after 15 minutes of inactivity.

**Fix**: Set up a free ping at [cron-job.org](https://cron-job.org):
- URL: `https://your-service-name.onrender.com/api/branches`
- Interval: Every **10 minutes**
- Method: GET

This keeps the service warm 24/7 at zero cost.

---

## Step 4: Custom Domain (Optional)

In Render → Settings → Custom Domains:
- Add `lyne.qelto.in`
- Add the DNS CNAME record shown at your domain provider

---

## Step 5: Run DB Migration on Production

After first deploy, run this once locally to sync the schema:

```bash
cd server
export DIRECT_URL="postgresql://postgres.unarsbnqapolesigmajg:login2dit007@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
export DATABASE_URL="$DIRECT_URL"
npx prisma db push
```

---

## Troubleshooting

**Build fails on Render:**
Check that `server/` has its own `package.json` with a `build` script.

**App opens but can't login (500 errors):**
- Check Render logs → ensure `[INIT] DB connection established` appears
- Verify all 5 env vars are set correctly

**Socket.io disconnects:**
In Render → Settings → Enable **"Keep Pings"** or upgrade to paid (Socket.io is stable on free tier for < 50 concurrent connections).

---

## Local Dev (After This Fix)

The `.env` file now uses the IPv4 pooler URL. Run:

```bash
cd /home/dit/Desktop/qeltowait/qeltowait
export PATH=/home/dit/node-v20/bin:$PATH
pkill -f "ts-node-dev" 2>/dev/null; pkill -f "vite" 2>/dev/null
npm run dev
```
