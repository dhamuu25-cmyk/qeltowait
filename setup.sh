#!/bin/bash
set -e
echo "── Qelto Lyne Setup ──"

# Check node
node_ver=$(node -v 2>/dev/null || echo "none")
echo "[1] Node: $node_ver"

# Install deps
echo "[2] Installing frontend deps..."
npm install --silent
echo "[3] Installing server deps..."
cd server && npm install --silent

# Generate Prisma
echo "[4] Generating Prisma client..."
npx prisma generate

# Create .env if missing
if [ ! -f .env ]; then
  cp .env.example .env
  echo "[5] Created server/.env from example — edit it before running"
fi

cd ..
echo ""
echo "Done! Next steps:"
echo "  1. Edit server/.env with your database credentials"
echo "  2. cd server && npx prisma db push"
echo "  3. npm run dev"
