# ☁️ Qelto Lyne — Cloud Deployment Guide (Trio Setup)

This guide covers the **Vercel + Render + Supabase** trio deployment.

### Architecture Overview
- **Database**: Supabase (PostgreSQL)
- **Backend API & WebSockets**: Render (Node.js/Express)
- **Frontend App**: Vercel (React/Vite)

---

## Step 1: Push Code to GitHub

```bash
cd /home/dit/Desktop/qeltowait/qeltowait
git add .
git commit -m "Configure Vercel + Render trio setup"
git push
```

---

## Step 2: Deploy Backend on Render.com

1. Go to **[Render.com](https://render.com/)** → **New +** → **Web Service**
2. Connect your GitHub account and select your `qeltowait` repository.
3. Configure as follows:
   - **Root Directory**: `server`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
   - **Region**: Singapore (AP-South)
4. Add these Environment Variables:

| Key | Value |
| :--- | :--- |
| `DATABASE_URL` | `postgresql://postgres.unarsbnqapolesigmajg:login2dit007@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true` |
| `DIRECT_URL` | `postgresql://postgres.unarsbnqapolesigmajg:login2dit007@aws-0-ap-south-1.pooler.supabase.com:5432/postgres` |
| `JWT_SECRET` | `your_secret_crypto_string_123` |
| `MASTER_ADMIN_USER` | `qeltomaster` |
| `MASTER_ADMIN_PASS` | `qeltopassword` |
| `NODE_ENV` | `production` |

5. Click **Create Web Service**. 
6. Wait for it to deploy and copy your new backend URL (e.g., `https://qeltowait-backend.onrender.com`).

---

## Step 3: Deploy Frontend on Vercel.com

1. Go to **[Vercel.com](https://vercel.com/)** → **Add New Project**.
2. Select your `qeltowait` repository.
3. Vercel will auto-detect Vite. Leave the default build settings:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Expand **Environment Variables** and add:

| Key | Value |
| :--- | :--- |
| `VITE_API_URL` | `https://qeltowait-backend.onrender.com` *(Paste your Render URL from Step 2 here)* |

5. Click **Deploy**.

---

## Step 4: Keep the Free Backend Awake
Render's free tier sleeps after 15 minutes of inactivity. To prevent this, set up a free background ping:
1. Go to [cron-job.org](https://cron-job.org)
2. Create a Ping for your Render URL: `https://qeltowait-backend.onrender.com/api/branches`
3. Set the interval to every **10 minutes**.

Your platform layout is now infinitely scalable and split exactly as requested! Vercel handles all global frontend CDN caching while Render executes the Express queue logic.
