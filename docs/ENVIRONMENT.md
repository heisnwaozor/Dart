# Environment Variable Reference & Secrets Handling Guide

All runtime configuration for Dart is loaded via environment variables. Keep `.env` local and never commit real credentials to Git.

## Variable Reference

| Variable | Layer | Type | Required | Default / Example | Description |
| --- | --- | --- | --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Frontend / OAuth | `string` | Optional | `your-google-oauth-client-id.apps.googleusercontent.com` | Google OAuth 2.0 Web Client ID for sign-in. |
| `VITE_GITHUB_CLIENT_ID` | Frontend & Backend / OAuth | `string` | Optional | `your-github-oauth-client-id` | GitHub OAuth App Client ID used by `/api/auth/github`. |
| `GITHUB_CLIENT_SECRET` | Backend / OAuth | `string` | Required for GitHub OAuth | `your-github-oauth-client-secret` | GitHub OAuth App Client Secret (server-only). |
| `SESSION_SECRET` | Backend / Auth | `string` | Recommended (required in prod) | `replace-with-a-32-byte-random-secret` | HMAC signing secret for verification codes (`server/api.js`, `api/auth/*`). |
| `RESEND_API_KEY` | Backend / Email | `string` | Optional | `re_your_resend_api_key` | Resend API key for sending verification emails; falls back to dev code logging if unset. |
| `PORT` | Backend / Server | `number` | Optional | `5173` | HTTP port for `server.js`. |

## Database Layer

Dart uses Node.js built-in `node:sqlite` (`DatabaseSync`) storing state in `dart.sqlite` in the repository root (`server/db.js`). No external database URL or credential is required.

## Secrets Handling Best Practices

1. **Never commit `.env` files or raw tokens** — `.gitignore` ignores `.env*` while keeping `.env.example` tracked with placeholder values only.
2. **Never prefix server secrets with `VITE_`** — Vite embeds `VITE_*` variables into the public client bundle. Keep `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, and `RESEND_API_KEY` server-only.
3. **Use platform secret managers in production** — Configure secrets in Vercel / Railway / Render environment settings rather than checked-in files.
4. **Rotate exposed keys immediately** — Run `npm run security:check` before committing to catch accidental secret leaks.
