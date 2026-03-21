# 📘 Qelto Lyne: The Master Guide (Basic to Pro)

Welcome to the **Qelto Lyne** Salon Token Booking Platform. This guide covers everything from your first setup to a scaled production deployment.

---

## 🛠️ 1. Prerequisites (The Basics)
Before you begin, ensure you have these installed:
- **Node.js (v20 or higher)**: [Download here](https://nodejs.org/)
- **Git**: For version control.
- **Visual Studio Code**: Recommended IDE.

---

## 💻 2. Local Development Setup

### Step A: Install Dependencies
Open your terminal in the project root and run:
```bash
npm install
cd server && npm install
```

### Step B: Environment Configuration
Create a file named `.env` inside the `server/` directory and paste the following:
```env
# PostgreSQL / Supabase URLs
DATABASE_URL="your_postgresql_url"
DIRECT_URL="your_direct_postgresql_url"

# Authentication
JWT_SECRET="generate_a_random_long_string_here"

# Master Admin (Platform Governance)
MASTER_ADMIN_USER=qeltomaster
MASTER_ADMIN_PASS=qeltopassword

# Server Port
PORT=3001
```

### Step C: Database Sync (Prisma)
To create the tables in your database:
```bash
cd server
npx prisma db push
```

### Step D: Running the App
From the **root directory**, run:
```bash
npm run dev
```
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001

---

## ☁️ 3. Production Deployment ($0 Forever)

### Part 1: Database (Supabase)
1. Create a free project at [Supabase](https://supabase.com/).
2. Go to **Settings > Database** to find your Connection Strings.
3. Use the **Transaction** string for `DATABASE_URL` and **Session** string for `DIRECT_URL`.

### Part 2: Backend & Frontend (Render / Railway)
The platform is optimized to serve the frontend from the backend server.
1. Connect your GitHub Repo to **Render.com**.
2. Create a new **Web Service**.
3. **Build Command**: `npm run build`
4. **Start Command**: `npm start`
5. **Env Vars**: Copy all variables from your local `.env` to the Render Dashboard.

---

## 🔐 4. Platform Governance (Master Portal)
Access the Master Admin panel to approve new salons and monitor global activity.
- **URL**: `http://your-domain.com/qelto/master/login`
- **Credentials**: Use the `MASTER_ADMIN_USER` and `MASTER_ADMIN_PASS` from your `.env`.

---

## 🚀 5. Performance Optimizations (Tech Specs)
This platform includes built-in optimizations:
- **Unified Bootstrap**: Loads initial dashboard data in a single API call.
- **Server-Side Filtering**: Only fetches bookings for the next 48 hours for maximum speed.
- **Composite Indexes**: Optimized for PostgreSQL to handle thousands of bookings instantly.

---

## ❓ Troubleshooting
- **Port 3001 busy?**: Change the `PORT` in `.env`.
- **Database error?**: Ensure your Supabase IP allowlist allows the deployment platform (or set to `0.0.0.0/0`).
- **Prisma issues?**: Run `npx prisma generate` in the `server` folder.

---
*Created by Antigravity for Qelto Lyne (2026)*
