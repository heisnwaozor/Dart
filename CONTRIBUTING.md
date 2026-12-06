# Contributing to Dart

Welcome to **Dart: Cryptographic Hackathon Voting on Pollar & Stellar**! Thank you for helping build the persistent backend, cryptographic verification, and security infrastructure for Dart.

Please follow every step in this guide carefully so your Pull Request can be reviewed and merged smoothly.

## 1. Pick an Issue & Understand Scope

1. Browse the [GitHub Issues](https://github.com/heisnwaozor/Dart/issues) under the **Backend & Persistent Database** milestone.
2. Check the **Complexity** label (`Trivial (100)`, `Medium (150)`, `High (200)`) and read the **Requirements** and **Definition of Done**.
3. Leave a short comment on the issue claiming it (e.g., `Working on this issue`) so two contributors do not duplicate effort.
4. Check if the issue depends on another issue (for example, `POST /votes` depends on the database schema and SEP-53 verification utility).

## 2. Local Environment Setup

### Prerequisites
* Node.js v20+ (v22 recommended for native `node:sqlite` support)
* npm v10+
* Git

### Clone & Install

```bash
# Fork the repository on GitHub first, then clone your fork:
git clone https://github.com/<your-username>/Dart.git
cd Dart

# Add upstream remote so you can stay synced with main
git remote add upstream https://github.com/heisnwaozor/Dart.git

# Install dependencies
npm install

# Copy the environment template and fill in any local values
cp .env.example .env
```

### Run Locally

```bash
# Start the Vite frontend dev server (http://localhost:5173)
npm run dev

# Start the local Node API + SQLite server
npm run server
```

## 3. Branch Workflow (Required for Every Issue)

**Never commit directly to `main`.** Every issue must be solved in its own dedicated branch with a clear, descriptive branch name before you push your work.

### Branch Naming Convention

Use the format: `<type>/issue-<number>-<short-kebab-description>`

| Type | When to use | Example Branch Name |
| :--- | :--- | :--- |
| `feat` | New API endpoint, schema, auth, or feature | `feat/issue-12-post-votes-sep53` |
| `fix` | Bug fix, input validation, or hardening | `fix/issue-22-input-validation` |
| `docs` | Architecture specs, schema docs, or guides | `docs/issue-1-backend-stack` |
| `test` | Unit tests, integration tests, or CI checks | `test/issue-28-vote-verification` |
| `chore` | Cleanup, migrations, or config changes | `chore/issue-26-remove-localstorage` |

### Step-by-Step Git Commands

Before starting work (or before committing your completed work if you started in your working directory):

```bash
# 1. Fetch latest upstream changes and sync main
git fetch upstream
git checkout main
git pull upstream main

# 2. Create and switch to a new branch for your issue
git checkout -b feat/issue-<number>-<short-description>
```

If you already made edits locally before creating a branch, create and switch to the new branch right away (your uncommitted changes stay intact in your working tree):

```bash
git checkout -b feat/issue-<number>-<short-description>
```

## 4. Implementation & Verification Checklist

Before committing and pushing your branch, run **all** of the following checks locally and verify every single one passes with zero errors:

```bash
# 1. Run the Malware & Supply-Chain Security Scan
npm run security:check

# 2. Run the automated security and unit test suite
npm test

# 3. Run the linter
npm run lint

# 4. Run the TypeScript check and Vite production build
npm run build
```

### Code & Security Rules
* Do **not** commit `.env`, private keys, Stellar secret seeds (`S...`), or real OAuth client secrets.
* Do **not** introduce unsafe dynamic execution (`eval`, `new Function`), external unverified dependencies, or suspicious npm lifecycle scripts (`postinstall`). All Pull Requests are automatically scanned by the repository malware detector in CI.
* Keep changes focused on the single issue you claimed. Avoid unrelated formatting edits.
* Update `.env.example` and documentation (`/docs/*.md` or `README.md`) whenever you add new environment variables or API routes.

## 5. Commit, Push Your Branch & Open a Pull Request

When you have finished your issue and verified all checks pass:

```bash
# 1. Inspect modified and untracked files
git status

# 2. Stage your changes
git add .

# 3. Commit with a clear message referencing the issue number
git commit -m "feat: implement <short summary> (#<issue-number>)"

# 4. Push your new branch to your GitHub fork (origin)
git push -u origin feat/issue-<number>-<short-description>
```

### Opening the Pull Request
1. Go to `https://github.com/heisnwaozor/Dart` on GitHub and click **Compare & pull request** for your newly pushed branch.
2. Fill out the Pull Request template completely:
   * Include `Closes #<issue-number>` in the PR description so the issue links and auto-closes upon merge.
   * Summarize what changed, how you tested it, and include screenshots or curl output for API/UI changes.
   * Confirm that `npm run security:check`, `npm test`, `npm run lint`, and `npm run build` all passed.
3. Wait for the automated **Security & CI** workflow (which runs the malware check test, build, and lint) to turn green before requesting review.
