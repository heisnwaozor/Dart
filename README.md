# Dart: Cryptographic Hackathon Voting on Pollar & Stellar

Dart is a decentralized, gasless community voting platform built for Web3 and AI hackathons (such as the LATAM Builders Summit). It integrates with the **Pollar network** (`@pollar/react` and `@pollar/core`) to provide frictionless social login, instant non-custodial Stellar wallet provisioning, and cryptographic non-repudiation using **Stellar SEP-53 message signing**.

---

## 🌟 Key Features

* **Sketchy Hand Holding a Dart Aesthetic**: Hand-drawn architectural concept art logo with electric royal blue, cyan, and pure white accents.
* **Frictionless Social Onboarding**: One-click Google, GitHub, or Email login via Pollar with automatic gas-sponsored Stellar wallet keypair derivation.
* **Stellar SEP-53 Cryptographic Non-Repudiation**: Every vote is signed with an Ed25519 keypair and canonical SEP-53 payload (`Stellar Signed Message: HackathonVote`), ensuring auditable, tamper-proof voting records.
* **Anti-Sybil Defense**: Strict 1-vote-per-wallet rule with the flexibility to switch or update votes before the deadline.
* **Real-time Standings & Leaderboard**: Animated podium (#1, #2, #3) with live vote counts and dynamic progress shares.
* **Audit Explorer**: Public verification ledger inspecting raw message payloads, Ed25519 signature hexes, voter addresses, and Merkle root epochs.
* **Full Dark & Light Mode**: Persistent theme toggle powered by Tailwind CSS.
* **100% Responsive Design**: Tested across mobile, tablet, laptop, and ultra-wide displays.

---

## 🛠️ Tech Stack

* **Framework**: React 19 + TypeScript + Vite
* **Styling**: Tailwind CSS + Custom Mindblowing Keyframe Animations
* **Identity & Signing**: `@pollar/react` + `@pollar/core` (Stellar SEP-53)
* **Icons & Feedback**: Lucide Icons + Canvas-Confetti

---

## 🚀 Getting Started

### Prerequisites

* Node.js v18+ (tested on v22)
* npm or pnpm

### Installation

```bash
# Clone the repository
git clone https://github.com/heisnwaozor/Dart.git
cd Dart

# Install dependencies
npm install

# Start development server
npm run dev
```

The application will be accessible at `http://localhost:5173/`.

### Production Build

```bash
npm run build
npm run preview
```

## Security & Malware Checks

Every commit and Pull Request is verified with automated malware and supply-chain checks covering obfuscated droppers, reverse shells, Trojan Source bidi characters, credential exfiltration, risky lifecycle hooks, and untrusted registry tarballs:

```bash
# Run the static malware & supply-chain scan across the repository
npm run security:check

# Run the malware detection & security unit tests
npm test
```

## Contributing

We welcome contributors! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before picking up an issue from the **Backend & Persistent Database** milestone.

Quick workflow summary for contributors:
1. Claim an issue on GitHub and review its **Complexity**, **Requirements**, and **Definition of Done**.
2. Create a dedicated feature branch from `main` (for example: `git checkout -b feat/issue-12-post-votes`).
3. Implement your changes, then run `npm run security:check`, `npm test`, `npm run lint`, and `npm run build`.
4. Commit and push your branch (`git push -u origin <your-branch-name>`), then open a Pull Request referencing `Closes #<issue-number>`.

## 📜 License

MIT License.

## Local Backend Setup

The Dart backend lives in `server.js` and `server/` (HTTP API + SQLite persistence):

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Start the backend server (default http://localhost:5173)
npm run server

# 4. Verify health endpoint
curl http://localhost:5173/api/health
```

Run backend tests and lint checks locally:

```bash
npm test
npm run lint
npm run security:check
```
