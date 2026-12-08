# Dart Backend API Error Reference

All backend API endpoints (both `server/api.js` and serverless `api/auth/*` handlers) return a standardized JSON error envelope whenever a request fails:

```json
{
  "ok": false,
  "code": "ALREADY_VOTED",
  "error": "This wallet has already cast a vote in this hackathon.",
  "details": {
    "voterWallet": "G...",
    "existingProjectId": "proj_superswap",
    "votedAt": "2026-11-14T16:20:00Z"
  }
}
```

## Envelope Fields

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `ok` | `boolean` | Yes | Always `false` for error responses. |
| `code` | `string` | Yes | Stable machine-readable error code for frontend branching and i18n. |
| `error` | `string` | Yes | Clear, actionable human-readable message suitable for direct UI display. |
| `details` | `object` | No | Optional structured context (e.g. `field`, `missingFields`, `retryAfterSeconds`). |

## Error Code Catalog

| Code | HTTP Status | Trigger | Suggested Frontend Prompt |
| --- | --- | --- | --- |
| `VALIDATION_ERROR` | `400` | Missing or malformed required fields / query parameters. | Highlight `details.field` or `details.missingFields`. |
| `INVALID_JSON` | `400` | Request body is not valid JSON. | Show generic request formatting error. |
| `EXPIRED_WINDOW` | `400` / `403` | Verification OTP token expired or voting window closed. | Prompt user to request a fresh code or inform voting ended. |
| `INVALID_VERIFICATION_CODE` | `400` | OTP code or HMAC verification token does not match. | Ask user to re-enter the 6-digit code. |
| `INVALID_SIGNATURE` | `400` | Missing or malformed cryptographic signature on vote submission. | Prompt user to re-sign the vote payload with their wallet. |
| `ALREADY_VOTED` | `409` | Voter wallet has already cast a vote. | Show existing vote details from `details.existingProjectId`. |
| `RATE_LIMITED` | `429` | Too many requests within the active rate-limit window. | Disable retry button for `details.retryAfterSeconds` seconds. |
| `NOT_FOUND` | `404` | User, project, or API route does not exist. | Show not-found state or navigate back to catalog. |
| `METHOD_NOT_ALLOWED` | `405` | Unsupported HTTP verb on endpoint. | Internal client bug; check allowed methods in `details.allowedMethods`. |
| `OAUTH_NOT_CONFIGURED` | `503` | `GITHUB_CLIENT_SECRET` missing on backend. | Offer email or wallet sign-in fallback. |
| `OAUTH_EXCHANGE_FAILED` | `400` | GitHub OAuth code exchange or profile fetch failed. | Ask user to restart GitHub sign-in. |
| `INTERNAL_ERROR` | `500` | Unexpected server failure. | Show retry banner. |
