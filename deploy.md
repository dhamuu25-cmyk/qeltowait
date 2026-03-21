# Deployment & Local Run Guide - Qelto Lyne

## 🚀 Local Quickstart (PostgreSQL / Supabase)
To run the optimized platform locally with your live database:
1. **Prepare**: Ensure `.env` in `server/` has your Supabase credentials.
2. **Build**: Run `npm run build` in the root folder (first time or after changes).
3. **Launch**: Run `npm run dev` in the root folder.
4. **Access**: Open **`http://localhost:3001`** in your browser.

---

## ☁️ Cloud Deployment Setup
Follow these steps to deploy Qelto Lyne for $0 forever.
1. **Create Project**: Go to [Supabase](https://supabase.com/) and create a new project.
2. **Database URL**: Go to **Project Settings > Database**. 
    - Copy the **Connection String** (Transaction mode, port 6543) for `DATABASE_URL`.
    - Copy the **Direct Connection String** (Session mode, port 5432) for `DIRECT_URL`.
3. **Run Migrations**: 
    - Locally, run: `npx prisma migrate deploy` (after setting `.env`).
    - Alternatively, use the Supabase SQL Editor to paste the content of your prisma migrations if needed.

## 2. Server Hosting Options ($0)

### Option A: Render (Easiest for Express)
1. **New Web Service**: Connect your GitHub repo.
2. **Root Directory**: Leave blank (run from the root of the project).
3. **Build Command**: `cd server && npm install && npm run build`
4. **Start Command**: `cd server && npm start`
5. **Environment Variables**:
    - `DATABASE_URL`: Your Supabase connection string.
    - `DIRECT_URL`: Your Supabase direct connection string.
    - `MASTER_ADMIN_USER`: your_username
    - `MASTER_ADMIN_PASS`: your_password
    - `PORT`: (Render sets this automatically).

### Option B: Railway (Highly Powerful)
1. **New Project**: Connect GitHub.
2. **Environment Variables**: Same as Render.
3. Railway will detect the `package.json` and start the server automatically.

## 3. Frontend Optimization
Qelto Lyne is consolidated! The server serves the `dist` folder automatically.
- No separate Vercel/Netlify frontend deployment is required if using Render or Railway.
- If you WANT to split them, you can host the `dist` folder on **Vercel Hobby** and point the API calls to your Render/Railway backend.

## 4. Supabase RLS (Security)
Ensure your bookings and profiles tables have appropriate Row Level Security (RLS) policies if you ever access them directly from the client (though currently all access is via the Express API for security).

## Summary of Changes
- **Unified Build**: One server for everything.
- **PostgreSQL Ready**: Schema updated for Supabase.
- **Auto-Cleanup**: Database stays small forever.
- **Premium Branding**: New modern logo applied to manifest, icons, and hero.
