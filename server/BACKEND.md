# Backend Development Guide

This guide covers setting up, running, and developing the Dart backend server.

## Prerequisites

- Node.js v18+ (tested on v22)
- npm or pnpm
- SQLite (included with Node.js)

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

The server will start at `http://localhost:5173`.

## Environment Variables

Copy the example file and configure:

```bash
cp .env.example .env
```

Required variables:
- `VITE_GOOGLE_CLIENT_ID` - Google OAuth client ID
- `VITE_CORS_ORIGINS` - Comma-separated allowed origins (dev: `http://localhost:5173,http://localhost:3000`)

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot reload |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |
| `npm run lint` | Run ESLint |
| `npm run test` | Run tests |
| `npm run security:check` | Run malware/supply-chain scan |

## API Endpoints

### Health & Readiness
- `GET /health` - Liveness check (returns 200 OK)
- `GET /ready` - Readiness check (returns 200 OK)

### Authentication
- `POST /api/auth/google` - Google OAuth login
- `POST /api/auth/email` - Email OTP login
- `POST /api/auth/verify` - Verify OTP code

### Voting
- `GET /api/votes` - Get current standings
- `POST /api/votes` - Submit vote (SEP-53 signed)
- `GET /api/votes/audit` - Audit trail

## Database

Uses SQLite with `better-sqlite3`. Database file: `data/dart.db`

### Schema
- `users` - Voter/builder accounts
- `votes` - SEP-53 signed vote records
- `builders` - Hackathon project submissions

### Migrations
Run automatically on server start. To reset:

```bash
rm data/dart.db && npm run dev
```

## Project Structure

```
server/
├── server.js          # Main HTTP server
├── api.js             # API route handlers
├── db.js              # Database connection & queries
├── auth.js            # Authentication logic
├── voting.js          # Voting logic
└── schema.sql         # Database schema
```

## Development Workflow

1. Create feature branch: `git checkout -b feat/issue-XX`
2. Make changes
3. Run checks: `npm run security:check && npm test && npm run lint && npm run build`
4. Commit & push: `git push -u origin feat/issue-XX`
5. Open PR with `Closes #<issue-number>`

## Testing

```bash
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

## Deployment

The server runs on Vercel with `server.js` as the entry point. Environment variables must be set in Vercel dashboard.

## Troubleshooting

### Port already in use
```bash
lsof -ti:5173 | xargs kill -9
```

### Database locked
```bash
rm data/dart.db && npm run dev
```

### CORS errors
Check `VITE_CORS_ORIGINS` in `.env` matches your frontend URL.
