# Production Deployment Guide (Vercel + Backend Host)

## 1. Architecture Overview
- **Frontend (Vite + React):** Hosted on Vercel (`npm run build` -> `dist/`).
- **Backend API (`server.js` / `/api/*`):** Hosted on Vercel Serverless Functions or a dedicated Node.js 22+ host (Render / Railway / Fly.io) backed by persistent SQLite or managed PostgreSQL/Supabase with connection pooling (PgBouncer / Transaction Pooler on port `6543`).

## 2. Required Environment Variables

| Variable | Scope | Example / Notes |
| :--- | :--- | :--- |
| `APP_ENV` / `NODE_ENV` | Backend | `production` (or `staging`) |
| `PORT` | Backend | `8080` (ignored on Vercel serverless) |
| `SESSION_SECRET` | Backend | >= 32-char random hex secret (`openssl rand -hex 32`) |
| `CORS_ALLOWED_ORIGINS` | Backend | `https://dart.vercel.app,https://app.dart.xyz` (never `*`) |
| `DATABASE_URL` | Backend | Pooled PostgreSQL URI (`?pgbouncer=true&connection_limit=10`) or `DART_DB_FILE` |
| `VITE_GITHUB_CLIENT_ID` | Frontend + Backend | GitHub OAuth App Client ID |
| `GITHUB_CLIENT_SECRET` | Backend | GitHub OAuth App Client Secret |
| `RESEND_API_KEY` | Backend | Resend transactional email API key for OTP verification |

## 3. Vercel Rewrite Rules (`/api/*`)
`vercel.json` MUST preserve `/api/*` routing so SPA fallback never swallows API requests:

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    {
      "source": "/((?!api/).*)",
      "destination": "/index.html"
    }
  ]
}
```

If hosting the backend separately (e.g., `https://api.dart.xyz`), add a proxy rewrite **before** the SPA catch-all:
`{ "source": "/api/(.*)", "destination": "https://api.dart.xyz/api/$1" }`.

## 4. DNS, OAuth & CORS Pre-Launch Checklist
1. Point apex/subdomain DNS records to Vercel (`A 76.76.21.21` / `CNAME cname.vercel-dns.com`).
2. Register GitHub OAuth callback URL: `https://<your-domain>/oauth.html`.
3. Confirm `CORS_ALLOWED_ORIGINS` matches exact scheme + host without trailing slashes.
4. Run `node scripts/verify-deploy-config.mjs` and verify `GET /api/status` returns `{"ok": true}` after deploy.
