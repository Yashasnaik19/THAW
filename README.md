# THAW — Yesterday's Blocker. Today's Breakthrough.

> **Blocker-to-Breakthrough GitHub Repository Forensics, Ecosystem Drift Analysis, and Revival Patch Studio.**

THAW discovers stagnant or abandoned public GitHub repositories, diagnoses *why* development stopped using real commit history and manifest forensics, compares the frozen dependency state against live package registries (`npm`, `PyPI`, `Cargo`), and generates actionable revival patches (`revive.patch`, `REVIVE.md`, `dependency-audit.json`) or cross-project **Remix** MVP architectures.

---

## Why THAW? (The Hackathon Pitch)

Millions of promising hackathon prototypes, side projects, and open-source tools sit frozen in "cold storage" because of a dependency deprecation, runtime mismatch, or missing companion module that was painful years ago—but is trivial to solve today.

Instead of acting as a generic repository summarizer, **THAW answers five concrete forensic questions**:

1. **What stopped development?** — Inspects default-branch commit history, file trees, README excerpts, open issues, lockfiles, and manifests.
2. **What evidence supports the diagnosis?** — Separates observed repository facts from hypotheses and redacts secrets before analysis.
3. **What changed in the ecosystem since the last commit?** — Queries live `npm`, `PyPI` (with full PEP 440 specifier resolution), and `Cargo` registries to detect deprecated packages, major version drift, and safe satisfying upgrades.
4. **Is the repo worth reviving, remixing, or archiving?** — Computes a transparent **100-point Opportunity Score** across five 20-point dimensions and issues a **`THAW`**, **`REMIX`**, or **`LET_REST`** verdict.
5. **What is the first concrete fix?** — Generates unified diffs (`revive.patch`), `REVIVE.md` runbooks, `dependency-audit.json`, and downloadable `.zip` revival bundles—or merges two `LET_REST` repos in **Remix Studio** into a 12-hour MVP blueprint (`REMIX.md`).

---

## Core Capabilities

- **Cold-Storage Repository Discovery**: Scans any public GitHub profile (`POST /api/scan`) with bounded concurrency and filters for repositories whose default branch has been inactive for 6+ months.
- **Live AI Forensics + Zero-Cost Local Fallback**:
  - **Primary Live AI (`AI_PROVIDER=coarena`)**: Server-side OpenAI-compatible integration via `https://coarena.ai/api/v1/chat/completions` (`deepseek-v4-1-flash-1017`) with exponential backoff, JSON parsing, and strict server-side provider attribution.
  - **Browser-Local ML & Deterministic Fallback**: Client-side `@huggingface/transformers` ONNX embeddings (`all-MiniLM-L6-v2` via WebGPU/WASM Web Worker) paired with deterministic rule-based classification and scoring—ensuring THAW works even without API keys or during external rate limits.
  - **Explore Demo Mode**: Built-in curated showcase fixtures (`thaw-showcase/*`) that run the entire Investigation, Diff Viewer, Patch Studio, and Remix Studio workflow offline with zero external dependencies.
- **Public Package Registry Intelligence**:
  - **npm**: Queries `registry.npmjs.org` for latest versions, deprecation notices, and `semver` satisfying ranges.
  - **PyPI**: Queries `pypi.org/pypi/<pkg>/json` with a custom, unit-tested **PEP 440 parser and specifier matcher** (`~=`, `>=`, `<`, `==`, pre-release/post-release/epoch support).
  - **Cargo**: Queries `crates.io/api/v1/crates/<crate>` for Rust crate versions and release metadata.
- **100-Point Opportunity Rubric**: Transparent, inspectable breakdown across 5 factors (20 pts each):
  1. `evidence_quality`
  2. `dependency_maintenance`
  3. `configuration_health`
  4. `upgrade_path`
  5. `reusable_structure`
- **Verified Patch & ZIP Bundle Generation**:
  - Generates unified diffs (`diff`), validates base Git blob SHAs against inspected tree entries to prevent stale overwrites, and exports a downloadable `thaw-revival-<repo>.zip` (`jszip`) containing `revive.patch`, `REVIVE.md`, `patch-metadata.json`, and `dependency-audit.json`.
- **Authenticated GitHub Client & Conditional Caching**:
  - All GitHub API requests run server-side through `src/server/lib/github/client.ts` with `GITHUB_TOKEN` Bearer auth (5,000 req/hr quota), ETag / `If-None-Match` HTTP `304 Not Modified` caching, and in-flight request deduplication.
  - Client-side IndexedDB + `localStorage` analysis cache keyed by `owner/repo` and commit SHA.
- **Remix Studio**: Pair any two analyzed repositories to synthesize a combined problem statement, reusable modules from each repo, recommended stack, and a 12-hour implementation milestone plan exported as `REMIX.md`.

---

## Tech Stack

| Layer | Technology | Role in THAW |
| :--- | :--- | :--- |
| **Frontend** | **React 19**, **TypeScript 7**, **Vite 8** | Single-page application with modular Investigation, Cold Storage, Diff Viewer, Patch, and Remix views |
| **Styling & Motion** | **Tailwind CSS v4** (`@tailwindcss/vite`), **Motion**, **Lucide React**, **Recharts** | Frosted dark slate UI, animated state transitions, icons, and diagnostic visualizations |
| **Backend Server** | **Node.js**, **Express 4**, **`tsx`** | Unified port `3000` server (`server.ts`) mounting Vite middleware in dev and `/api/*` REST routes |
| **Primary AI Provider** | **Coarena API** (`deepseek-v4-1-flash-1017`) | Server-side forensic reasoning, ecosystem delta synthesis, and revival fix proposals |
| **Local Browser ML** | **`@huggingface/transformers` v4** (ONNX Runtime WebGPU/WASM) | Browser Web Worker (`all-MiniLM-L6-v2`) semantic cause classification across 10 forensic categories |
| **Validation & Parsing** | **Zod 4**, **`semver`**, Custom **PEP 440** engine | Strict request/response validation and ecosystem version-range resolution |
| **Patch & Archive** | **`diff` v9**, **`jszip` v3** | Verified unified patch generation and downloadable revival ZIP bundle creation |

---

## System Architecture

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Browser SPA (React 19 + Vite + Tailwind v4)                               │
│  ├─ Discovery & Cold Storage Dashboard                                    │
│  ├─ Investigation View, Diff Viewer, Patch Studio, Remix Studio           │
│  ├─ Web Worker ML Engine (@huggingface/transformers ONNX all-MiniLM-L6-v2)│
│  └─ IndexedDB / localStorage SHA-keyed Analysis Cache                     │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ HTTP (/api/*)
                                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Express Backend (server.ts -> src/server/routes.ts)                       │
│  ├─ GitHub Forensic Collector (src/server/lib/github/*)                   │
│  │    • Server-side GITHUB_TOKEN auth + ETag/304 cache + deduplication    │
│  │    • Bounded concurrency, 5 latest commits, manifests, README, issues  │
│  │    • Payload compression & secret redaction (src/server/lib/security)  │
│  ├─ Registry Inspector (src/server/lib/registry/*)                        │
│  │    • Live lookups: npm + PyPI (PEP 440) + Cargo                        │
│  ├─ AI Provider Router (src/server/lib/ai/provider.ts)                    │
│  │    • Primary: Coarena OpenAI-compatible API (deepseek-v4-1-flash-1017) │
│  │    • Fallback: Deterministic taxonomy & 100-pt forensic scoring        │
│  └─ Patch Assembler (src/server/lib/patch/*)                              │
│       • Path blocklists, base blob SHA checks, unified diff, ZIP export   │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## Security & Forensic Guardrails

Built for safe inspection of arbitrary public repositories:

- **Zero Client-Side Secrets**: `COARENA_API_KEY` and `GITHUB_TOKEN` are read exclusively via `process.env` on the server—never exposed to browser JavaScript, `localStorage`, or API responses.
- **Secret Redaction**: `redactSecrets()` scrubs API keys, GitHub tokens, bearer strings, and connection URIs from READMEs/snippets before analysis while avoiding false positives on `process.env.*` references.
- **Strict Path Safety**: `validatePatchFilePath()` blocks path traversal (`..`), absolute paths, `.env*` secret files, `.github/workflows/*`, and lockfiles (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`, `poetry.lock`) from automated patch mutations.
- **Base Blob SHA Verification**: Deterministic patch assembly rejects updates when a file's `base_blob_sha` does not match the inspected repository tree.
- **Prompt Injection Hardening**: Repository READMEs, commits, and issues are treated as untrusted evidence—AI prompts explicitly separate observed facts from hypotheses and prohibit fabricating release dates or capabilities.

---

## API Reference

All endpoints are served under `/api` by `src/server/routes.ts`:

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health check and active AI provider summary |
| `GET` | `/api/ai/status` | Reports configured `AI_PROVIDER`, model name, and masked key status |
| `POST` | `/api/ai/test` | Executes a live minimal ping against Coarena and returns latency/connection status |
| `GET` | `/api/github/rate-limit` | Queries GitHub `/rate_limit` with `GITHUB_TOKEN` and returns real quota headers |
| `POST` | `/api/scan` | Discovers cold-storage (`6+` months inactive) public repos for a GitHub username or `DEMO` |
| `POST` | `/api/evidence` | Collects compressed repository forensics and live registry telemetry |
| `POST` | `/api/analyze` | Runs live AI diagnosis (Coarena when configured, or `DEMO` fixtures) |
| `POST` | `/api/patch` | Assembles verified `revive.patch`, `REVIVE.md`, metadata, or `.zip` bundle |
| `POST` | `/api/remix` | Synthesizes a 12-hour Remix MVP architecture and `REMIX.md` from two repositories |

---

## Quickstart & Local Setup

### 1. Prerequisites
- **Node.js** `20+` (or `22+`)
- **npm**

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables (Optional for Demo Mode)
Copy `.env.example` to `.env` and populate server-side keys for live AI and authenticated GitHub scanning:

```env
AI_PROVIDER=coarena
COARENA_API_KEY=your_coarena_api_key_here
COARENA_MODEL=deepseek-v4-1-flash-1017
GITHUB_TOKEN=your_read_only_github_pat_here
PORT=3000
```

> **Note:** `GITHUB_TOKEN` requires **no scopes** (read-only public repository access, raising the GitHub REST API quota from 60 to 5,000 requests/hour). If you do not configure API keys, click **Explore Demo** in the top navigation bar to evaluate the full THAW workflow using prepared fixtures.

### 4. Run the Application
```bash
npm run dev
```
Open `http://localhost:3000`.

### 5. Build & Type Check
```bash
npm run lint    # Runs tsc --noEmit
npm run build   # Builds frontend bundle into dist/
npm run start   # Starts production server on PORT (default 3000)
```

---

## Verification & Automated Tests

THAW includes unit test suites covering opportunity scoring, deterministic diagnostics, taxonomy classification, payload compression, PEP 440 Python version resolution, patch SHA validation, path blocklists, and secret redaction.

Run the full test suite:
```bash
npx tsx --test src/**/*.test.ts src/**/**/*.test.ts src/**/**/**/*.test.ts
```

**Verified Test Coverage (17/17 passing):**
- `src/lib/forensic/scoring.test.ts` — 100-point rubric summing, non-fabrication checks, Remix & Demo outputs
- `src/lib/ml/taxonomy.test.ts` — 10-category forensic taxonomy, similarity bands, 6-month inactivity cutoff, lockfile parsing, secret redaction during compression
- `src/server/lib/patch/generate.test.ts` — Unified diff + ZIP assembly, `dependency-audit.json`, base blob SHA mismatch rejection
- `src/server/lib/registry/pep440.test.ts` — PEP 440 version comparison and specifier (`~=`, `>=`, `<`, `==`) resolution
- `src/server/lib/security/paths.test.ts` — Traversal/lockfile/secret/workflow path rejection, secret redaction, GitHub username & URL sanitization

In the UI status bar, judges can also click:
- **Test AI Connection** (`POST /api/ai/test`) to verify live Coarena connectivity and latency.
- **GitHub API Status** (`GET /api/github/rate-limit`) to inspect live authenticated GitHub rate-limit headroom.

---

## Project Structure

```text
├── server.ts                          # Express + Vite unified server (port 3000)
├── index.html                         # SPA HTML entry point
├── package.json                       # Scripts and dependencies
├── .env.example                       # Environment template (no secrets)
└── src/
    ├── App.tsx                        # Main workspace state & workflow orchestration
    ├── types/                         # Shared TypeScript contracts (diagnostic, patch, repository)
    ├── components/
    │   ├── search/                    # Landing hero & GitHub handle search
    │   ├── cold-storage/              # Repository discovery cards & filters
    │   ├── investigation/             # Diagnostic autopsy, ecosystem delta, 100-pt breakdown
    │   ├── diff-viewer/               # Blocker-vs-fix side-by-side/unified diff viewer
    │   ├── patch/                     # Patch generation & ZIP bundle download studio
    │   ├── remix/                     # Dual-repo 12-hour Remix MVP studio
    │   └── layout/                    # TopBar & live AI/GitHub diagnostics status bar
    ├── lib/
    │   ├── ml/                        # Browser ONNX Web Worker, ML engine & forensic taxonomy
    │   ├── forensic/                  # 100-pt opportunity scoring & Remix synthesizer
    │   └── cache/                     # IndexedDB + localStorage SHA-keyed cache
    └── server/
        ├── routes.ts                  # Express /api/* route handlers with Zod validation
        └── lib/
            ├── ai/                    # Coarena client, repository analyzer, provider router
            ├── github/                # Authenticated GitHub REST client, commits, trees, manifests
            ├── registry/              # npm, PyPI (+ PEP 440), and Cargo registry clients
            ├── patch/                 # Deterministic diff assembler, validator, ZIP packager
            ├── security/              # Path safety guardrails & secret redaction/sanitization
            └── demo/                  # Offline deterministic demo engine & fixtures
```
