# SEP-53 Canonical Voting Message Specification

This specification defines the exact byte-for-byte payload signed by voters on the Dart frontend (`PollarClientService.buildSep53Message`) and verified by the backend (`server/sep53Spec.js`).

## 1. Domain Separation Prefix

Per [SEP-0053](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md), Stellar Ed25519 message signing prepends the 24-byte domain prefix:

```text
"Stellar Signed Message:\n"
```

before computing `SHA-256(prefix || utf8(message))` and signing the 32-byte digest with the voter's Ed25519 keypair.

## 2. Canonical Field Ordering & Newline Convention

- **Encoding:** UTF-8, no BOM, no trailing newline.
- **Line separator:** Strict Unix LF (`\n`). CRLF (`\r\n`) payloads MUST be rejected.
- **Exact 9-line field order:**

| Line | Format | Validation Rule |
| :--- | :--- | :--- |
| 1 | `Stellar Signed Message: HackathonVote` | Exact literal header |
| 2 | `application: "Dart Voting"` | Exact application domain |
| 3 | `hackathon: "<hackathonName>"` | Non-empty quoted string |
| 4 | `projectId: "<projectId>"` | Non-empty quoted project ID |
| 5 | `projectName: "<projectName>"` | Non-empty quoted project display name |
| 6 | `vote: 1` | Literal integer `1` |
| 7 | `voter: "<G...>"` | Valid 56-char Stellar Ed25519 public key (`^G[A-Z2-7]{55}$`) |
| 8 | `timestamp: <unix_ms>` | Integer Unix epoch milliseconds within ±300,000 ms (5 min) replay window |
| 9 | `nonce: "<nonce>"` | Unique 8–128 char random token (`^[a-zA-Z0-9_-]{8,128}$`) |

## 3. Valid Example Payload

```text
Stellar Signed Message: HackathonVote
application: "Dart Voting"
hackathon: "LATAM Builders Summit 2026"
projectId: "proj_solaris"
projectName: "Solaris MicroGrid"
vote: 1
voter: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
timestamp: 1765238400000
nonce: "dart_nonce_9f8a7b6c5d4e"
```

## 4. Invalid Example Payloads (Must Be Rejected)

1. **CRLF newlines (`\r\n`)** — alters SHA-256 digest and fails strict LF check.
2. **Reordered fields** — moving `nonce` before `timestamp` invalidates canonical line positions.
3. **Expired timestamp** — `timestamp` older than 5 minutes triggers replay rejection.
4. **Mismatched voter key** — `voter` line differs from authenticated/submitted `voterWallet`.
5. **Short or missing nonce** — fewer than 8 characters or empty string.
