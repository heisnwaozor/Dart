# Post-Migration End-to-End Verification Checklist

Run this checklist after deploying the persistent backend to **staging** and **production** to verify the full flow (`login -> submit -> vote -> leaderboard -> audit trail -> export -> security`).

## 1. Automated Pre-Flight Verification

Run the built-in verifier against the target deployment URL:

```bash
node scripts/verify-post-migration.mjs --base-url https://<your-deployment-domain>
npm run security:check
npm test
```

## 2. End-to-End Sign-Off Checklist

- [ ] **Social & Email OTP login provisions wallet and persists user in DB**
  - Sign in via Google/GitHub OAuth or Email OTP (`/api/auth/send-verification` -> `/api/auth/verify-code`).
  - Confirm a Stellar public address (`G...`) is provisioned and returned by `GET /api/users/<wallet>`.
  - Hard-refresh and verify the session and user record persist.
- [ ] **Builder project submission persists across browsers and hard refreshes**
  - Submit a project via Builder Portal (`POST /api/projects`).
  - Open an incognito/second browser window, load `GET /api/projects`, and confirm the new project is visible.
- [ ] **Signed SEP-53 ballot updates leaderboard in real time and enforces 1-vote-per-wallet**
  - Cast a signed SEP-53 vote (`POST /api/votes`).
  - Confirm the leaderboard increments immediately (`GET /api/projects` & `GET /api/votes`).
  - Attempt a second vote with the same wallet and verify the backend enforces the 1-vote-per-wallet invariant.
- [ ] **Audit explorer displays proof envelope and valid Merkle root**
  - Open the **Audit Explorer** tab and verify the latest vote shows its cryptographic proof envelope, wallet address, timestamp, and valid Merkle root.
- [ ] **Verified votes export downloads valid JSON**
  - Trigger the verified votes export and verify the downloaded file parses as valid JSON with expected vote fields (`id`, `projectId`, `voterWallet`, `signature`, `timestamp`).
- [ ] **Malware & security check passes on production release**
  - Run `npm run security:check` and confirm `[PASS] Malware & Supply-Chain Scan clean` with `0` findings.

## 3. Environment Sign-Off Record

| Environment | URL | Commit SHA | Verified By | Date (UTC) | Status |
|---|---|---|---|---|---|
| Staging | `TBD` | `TBD` | `@maintainer` | `YYYY-MM-DD` | PENDING |
| Production | `TBD` | `TBD` | `@maintainer` | `YYYY-MM-DD` | PENDING |
