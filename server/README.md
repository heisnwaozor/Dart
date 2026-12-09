# Dart Backend — Local Development Guide

The Dart backend is a lightweight ESM HTTP server (`server.js` + `server/api.js`) backed by Node.js built-in SQLite (`node:sqlite` in `server/db.js`).

## Prerequisites

- **Node.js 22.18+** (required for built-in `node:sqlite`)
- **npm 10+**

## Quick Start (< 5 minutes)

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env

# 3. Start the backend API + static server (default port 5173)
npm run server
```

## Database & Seeding

- `server/db.js` automatically initializes `dart.sqlite` and creates all tables (`users`, `projects`, `votes`, `judges`, `verifications`) on first boot via `getDatabase()`.
- No manual migration step is required; to reset local state, stop the server and remove `dart.sqlite`.

## API Endpoints

- `GET /api/projects` — List projects
- `POST /api/projects` — Submit a project
- `POST /api/votes` — Cast a signed vote
- `POST /api/auth/github` — GitHub OAuth token exchange
- `POST /api/auth/send-verification` & `POST /api/auth/verify-code` — Email verification flow

## Testing & Security Checks

```bash
# Run backend & supply-chain tests
npm test

# Run malware/secret scan
npm run security:check
```

## Troubleshooting

- **`ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite`**: Upgrade to Node.js 22.18+ (`node -v`).
- **Port 5173 already in use**: Start with `PORT=5174 npm run server`.
- **Resend email not delivered locally**: If `RESEND_API_KEY` is unset, verification codes are handled in local dev mode.
