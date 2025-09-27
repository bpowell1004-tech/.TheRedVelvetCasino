Red Velvet Casino — Fullstack (Ready to Deploy) v3
==================================================
/frontend → static site (Vercel)
/backend  → Node + Socket.IO (Render/Railway) + Postgres ledger

Setup:
  Backend:
    cd backend
    cp .env.example .env
    npm install
    psql < schema.sql
    node server.js
  Frontend:
    cd frontend
    # set SERVER_URL in config.js to your deployed backend URL
    npx serve

Deploy:
  Backend → Render (web service)
  Frontend → Vercel (static site)

Limits (server):
  Floor 1,000 • Loft 3,000 • Arena 2,000 • Den 4,000 Caps
House cut default 10%%.
