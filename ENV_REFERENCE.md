# Environment Variable Reference

This document describes all environment variables used by the Dart application.

## Required Variables

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth 2.0 Client ID from Google Cloud Console | Yes | `123456789-abc.apps.googleusercontent.com` |
| `VITE_CORS_ORIGINS` | Comma-separated list of allowed CORS origins | Yes | `http://localhost:5173,https://dart-cyan.vercel.app` |

## Optional Variables

| Variable | Description | Required | Default | Example |
|----------|-------------|----------|---------|---------|
| `VITE_GITHUB_CLIENT_ID` | GitHub OAuth Client ID (if GitHub auth enabled) | No | - | `Ov23likydacnWhm2cBjL` |
| `VITE_GITHUB_CLIENT_SECRET` | GitHub OAuth Client Secret | No | - | `xxxxxxxxxxxx` |
| `PORT` | Server port | No | `5173` | `3000` |
| `SESSION_SECRET` | Session encryption secret | No | Auto-generated | `super-secret-key` |
| `EXPO_PUBLIC_APP_LINK_DOMAIN` | Android App Links domain | No | - | `dart-cyan.vercel.app` |

## Development vs Production

### Development (.env)
```bash
VITE_GOOGLE_CLIENT_ID=dev-client-id
VITE_CORS_ORIGINS=http://localhost:5173,http://localhost:3000
PORT=5173
SESSION_SECRET=dev-secret-change-in-production
```

### Production (Vercel Dashboard)
Set these in Vercel Project Settings > Environment Variables:
- `VITE_GOOGLE_CLIENT_ID` - Production Google OAuth Client ID
- `VITE_CORS_ORIGINS` - `https://dart-cyan.vercel.app`
- `VITE_GITHUB_CLIENT_ID` - Production GitHub OAuth Client ID
- `VITE_GITHUB_CLIENT_SECRET` - Production GitHub OAuth Secret
- `SESSION_SECRET` - Strong random string (32+ chars)
- `PORT` - `10000` (Vercel default)

## Security Notes

1. **Never commit** `.env` files to git
2. Use `.env.example` as template for required variables
3. Generate strong `SESSION_SECRET`: `openssl rand -hex 32`
4. Rotate secrets periodically
5. Use different credentials for dev/staging/production

## Google Cloud Console Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create/select project
3. Enable Google+ API / Google Identity
4. Create OAuth 2.0 Client ID
5. Add authorized origins:
   - Development: `http://localhost:5173`
   - Production: `https://dart-cyan.vercel.app`
6. Add authorized redirect URIs:
   - Development: `http://localhost:5173/oauth.html`
   - Production: `https://dart-cyan.vercel.app/oauth.html`

## GitHub OAuth Setup

1. Go to [GitHub Developer Settings](https://github.com/settings/developers)
2. Create New OAuth App
3. Homepage URL: `https://dart-cyan.vercel.app`
4. Authorization callback: `https://dart-cyan.vercel.app/oauth.html`
5. Copy Client ID and generate Client Secret

## Verification

Run the security check to validate environment:
```bash
npm run security:check
```

This validates all required environment variables are set and properly formatted.
