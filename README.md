<div align="center">

# ❄️ THAW
### Yesterday's Blocker. Today's Breakthrough.

**Autonomous GitHub Repository Forensics, Ecosystem Delta Intelligence & Revival Patch Studio.**

[![Tests](https://img.shields.io/badge/tests-17%2F17%20passing-emerald.svg?style=flat-square)](https://github.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7%20%2F%207.0-blue.svg?style=flat-square)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19.0-61dafb.svg?style=flat-square)](https://react.dev)
[![AI Engine](https://img.shields.io/badge/AI%20Provider-Coarena%20%7C%20DeepSeek--V4--1-cyan.svg?style=flat-square)](https://coarena.ai)
[![Local ML](https://img.shields.io/badge/Local%20ML-ONNX%20all--MiniLM--L6--v2-purple.svg?style=flat-square)](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
[![License](https://img.shields.io/badge/license-MIT-slate.svg?style=flat-square)](LICENSE)

[**Live Demo Application**](https://ais-dev-dkopeqbexmkj4xcevhxqgw-421495834707.asia-southeast1.run.app) • [**Architecture**](#-system-architecture) • [**Judge Quickstart**](#-hackathon-judge-fast-track-60-second-demo) • [**API Reference**](#-api-endpoints--curl-examples) • [**Evaluation Matrix**](#-competitive-differentiation)

---

</div>

## 📌 Executive Summary

Over **200 million public repositories** exist on GitHub. More than **65% sit completely abandoned in "cold storage"**. 

Historically, projects did not die because their core idea was flawed; they died because of a **temporal technical blocker**:
- An outdated framework incompatible with modern Node/Python runtimes.
- An abandoned upstream library that broke during a major language update.
- Missing boilerplate or integration code that required too much manual effort at the time.
- Complex dependency version drift that overwhelmed the maintainer.

**Today, that equation has flipped.** Upstream ecosystems have matured, obsolete packages have modern drop-in replacements, and modern runtime APIs resolve the exact bugs that halted development years ago.

**THAW is not a generic code summarizer.** It is an automated forensic engine that reconstructs the exact historical blocker of a dead repository, cross-references it against live package registries (`npm`, `PyPI`, `Cargo`), computes a transparent **100-point Opportunity Score**, and generates verified code diffs (`revive.patch`), step-by-step runbooks (`REVIVE.md`), and dual-repository **Remix MVP architectures**.

---

## 🏆 Hackathon Judge Fast-Track (60-Second Demo)

Judges can evaluate THAW immediately with **zero configuration or API keys**:

1. **Open the Live App**: Launch [THAW Demo Preview](https://ais-dev-dkopeqbexmkj4xcevhxqgw-421495834707.asia-southeast1.run.app).
2. **Instant Demo Mode**: Click **"Explore Demo"** in the top navigation bar.
3. **Inspect Showcase Repositories**:
   - `thaw-showcase/neural-style-web`: Stalled on legacy OpenCV/Webpack build tooling; diagnosed with modern WebGL2/WebGPU replacement.
   - `thaw-showcase/attendance-qr-token`: Complete backend token API lacking frontend analytics; candidate for **Remix**.
   - `thaw-showcase/retro-synth-audio`: Frozen Web Audio API graph; actionable upgrade to AudioWorklet.
4. **Review 100-Point Opportunity Breakdown**: Inspect the 5-factor scoring model, historical commit forensics, and live registry diffs.
5. **Inspect & Download the Patch**:
   - Navigate to the **Diff Viewer** to inspect the proposed changes against original base blob Git SHAs.
   - Click **"Download Revival ZIP"** to receive a verified package containing `revive.patch`, `REVIVE.md`, and `dependency-audit.json`.
6. **Launch Remix Studio**:
   - Click **"Remix"** in the header.
   - Select two `LET_REST` repositories (e.g., QR Token Backend + Classroom Attendance Dashboard).
   - Watch THAW synthesize a **12-hour MVP architecture plan** and export `REMIX.md`.
7. **Verify Engine Diagnostics**:
   - Click **"Test AI Connection"** in the status bar to verify the live Coarena (`POST /api/ai/test`) endpoint latency.
   - Click **"GitHub API"** to verify authenticated rate limits (5,000 req/hr).

---

## 🔬 Core Innovations & Deep Technical Highlights

```
                                    ┌────────────────────────┐
                                    │ Public GitHub Repo URL │
                                    └───────────┬────────────┘
                                                │
                                    ┌───────────▼────────────┐
                                    │  Forensic Collector    │
                                    │  (ETag / 304 Caching)  │
                                    └───────────┬────────────┘
                                                │
                 ┌──────────────────────────────┴──────────────────────────────┐
                 │                                                             │
                 ▼                                                             ▼
  ┌─────────────────────────────┐                               ┌─────────────────────────────┐
  │   Live Registry Inspector   │                               │    Secret Scrubbing Engine  │
  │   - npm (semver range)      │                               │    - API keys, PATs, URIs   │
  │   - PyPI (PEP 440 engine)   │                               │    - Untrusted MD filtering │
  │   - Cargo (crates.io)       │                               └──────────────┬──────────────┘
  └──────────────┬──────────────┘                                              │
                 │                                                             │
                 └──────────────────────────────┬──────────────────────────────┘
                                                │
                                 ┌──────────────▼──────────────┐
                                 │     AI Provider Router      │
                                 └──────────────┬──────────────┘
                                                │
                     ┌──────────────────────────┴──────────────────────────┐
                     │                                                     │
                     ▼                                                     ▼
      ┌──────────────────────────────┐                      ┌──────────────────────────────┐
      │  Primary: Coarena AI Cloud   │                      │   Fallback: Local WebWorker  │
      │  - deepseek-v4-1-flash-1017  │                      │   - ONNX all-MiniLM-L6-v2    │
      │  - OpenAI-compatible stream  │                      │   - 10-Class Semantic Vector │
      └──────────────┬───────────────┘                      └──────────────┬───────────────┘
                     │                                                     │
                     └──────────────────────────┬──────────────────────────┘
                                                │
                                 ┌──────────────▼──────────────┐
                                 │ 100-Point Rubric Calculator │
                                 │ (THAW / REMIX / LET_REST)   │
                                 └──────────────┬──────────────┘
                                                │
                     ┌──────────────────────────┴──────────────────────────┐
                     │                                                     │
                     ▼                                                     ▼
      ┌──────────────────────────────┐                      ┌──────────────────────────────┐
      │     Revival Patch Studio     │                      │         Remix Studio         │
      │  - Base blob SHA match       │                      │  - Dual-repo module merge    │
      │  - Unified diff generation   │                      │  - 12-hr MVP milestone plan  │
      │  - ZIP bundle (JSZip)        │                      │  - REMIX.md export           │
      └──────────────────────────────┘                      └──────────────────────────────┘
```

### 1. Dual-Tier Forensic Architecture (Cloud AI + Browser ONNX)
- **Primary AI Provider (Coarena API)**: Uses server-side OpenAI-compatible Chat Completions (`https://coarena.ai/api/v1/chat/completions`) powered by `deepseek-v4-1-flash-1017` with exponential backoff and jitter. Provider attribution is cryptographically generated on the server (`analysis_source: 'COARENA_AI'`).
- **Zero-Cost Browser-Local ML**: If API keys are unconfigured or external services are rate-limited, THAW automatically switches to a dedicated **Web Worker running `@huggingface/transformers` ONNX `all-MiniLM-L6-v2`** (via WebGPU or WASM), computing 384-dimensional cosine similarity embeddings against 10 canonical forensic root-cause categories directly in the user's browser.

### 2. Custom PEP 440 Python Specifier Resolver
Python dependencies are notoriously difficult to resolve due to PEP 440 complex specifiers (`~=`, `>=`, `!=`, `===`, pre/post/dev releases, and epochs). Rather than delegating to an external black-box tool, THAW implements a **deterministic, zero-dependency PEP 440 version parser and comparator** in TypeScript (`src/server/lib/registry/pep440.ts`), unit-tested against real PyPI index metadata.

### 3. Cryptographically Verified Unified Patches
Generic AI tools often hallucinate non-existent files or apply diffs against modified code. THAW guarantees patch integrity:
- Extracts exact file snapshots from GitHub's Git Trees and Blob APIs.
- Checks Git object **Blob SHAs** before applying any line modification. If the remote blob has drifted, patch assembly safely halts.
- Generates strict unified diffs (`diff` v9) and exports downloadable ZIP archives containing `revive.patch`, `REVIVE.md` validation steps, and `dependency-audit.json`.

### 4. Enterprise Security & Secret Sanitization
- **Strict Server-Side Key Isolation**: Neither `COARENA_API_KEY` nor `GITHUB_TOKEN` is ever leaked to the client bundle, network payloads, or `localStorage`.
- **Automated Evidence Scrubbing**: All repository manifests, README excerpts, and commit messages pass through `redactSecrets()` before hitting the AI model, removing hardcoded bearer tokens, AWS credentials, and connection strings.
- **Path Traversal Shield**: The patch generator enforces strict validation (`validatePatchFilePath()`), blocking traversal attacks (`../`), absolute paths, workflow definitions (`.github/workflows/*`), and security manifests (`.env*`).

---

## 📊 The 100-Point Opportunity Rubric

Every repository evaluated by THAW receives a deterministic, transparent Opportunity Score ($0 - 100$) divided into five 20-point scoring dimensions:

$$\text{Opportunity Score} = S_{\text{evidence}} + S_{\text{maintenance}} + S_{\text{config}} + S_{\text{upgrade}} + S_{\text{structure}}$$

```
┌─────────────────────────────────┬─────┬────────────────────────────────────────────────────────┐
│ Dimension                       │ Max │ What We Measure                                        │
├─────────────────────────────────┼─────┼────────────────────────────────────────────────────────┤
│ 1. Evidence Quality             │  20 │ Commit depth, presence of lockfiles, issue trail       │
│ 2. Dependency Maintenance       │  20 │ Ratio of active vs deprecated registry dependencies    │
│ 3. Configuration Health         │  20 │ Modern build manifests, TypeScript configs, CI recipes │
│ 4. Clear Upgrade Path           │  20 │ Non-breaking semantic satisfying version availability   │
│ 5. Reusable Modular Structure   │  20 │ Decoupled business logic suitable for standalone revival│
└─────────────────────────────────┴─────┴────────────────────────────────────────────────────────┘
```

### The Verdict Engine:
- **`THAW` (Score $\ge 70$)**: Strong candidate for direct revival. Core architecture is sound; blocker is cleanly resolved by modern ecosystem updates. Patch generated.
- **`REMIX` (Score $45 - 69$)**: The project has valuable modular logic but outdated surrounding architecture. Best paired with a complementary repo in **Remix Studio**.
- **`LET_REST` (Score $< 45$)**: Technical debt, fundamental design obsolescence, or total lack of evidence makes revival uneconomical.

---

## 🥊 Competitive Differentiation

| Feature / Capability | GitHub Dependabot | GitHub Copilot | Generic LLM Chatbots | **THAW** |
| :--- | :---: | :---: | :---: | :---: |
| **Detects Why Project Stalled** | ❌ No | ❌ No | ⚠️ Surface guess | ✅ **Deep Forensic Analysis** |
| **Cross-Registry Intelligence** | ⚠️ Isolated PRs | ❌ No | ❌ Hallucinates dates | ✅ **Live npm/PyPI/Cargo queries** |
| **PEP 440 Specifier Math** | ⚠️ Partial | ❌ No | ❌ No | ✅ **Full In-Memory Specifier Engine** |
| **100-Pt Opportunity Rubric** | ❌ No | ❌ No | ❌ No | ✅ **Inspectable 5-Factor Scoring** |
| **Blob SHA Patch Verification**| ❌ No | ❌ No | ❌ No | ✅ **Cryptographic Base Check** |
| **Zero-Cost Offline Fallback** | ❌ Cloud only | ❌ Cloud only | ❌ Paid API only | ✅ **Browser ONNX + Demo Engine** |
| **Multi-Repo Remix Synthesis**  | ❌ No | ❌ No | ⚠️ Generic prompt | ✅ **12-Hour MVP Blueprinting** |
| **Zero Secret Leakage Guarantee** | N/A | N/A | ❌ Prompt leak risk | ✅ **Server-Side Isolated Proxy** |

---

## 🛠️ Complete Technology Stack

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND PRESENTATION & INTERACTION LAYER                                              │
│ • Framework:           React 19 (Functional components, hooks, strict concurrency)      │
│ • Language:            TypeScript 7.0 (Strict mode, full interface contracts)          │
│ • Build Tool:          Vite 8.3 (High-speed ESM bundling, Tailwind v4 compiler)        │
│ • Styling & Motion:    Tailwind CSS v4, Motion (Framer Motion v12), Lucide Icons       │
│ • Analytics & Viz:     Recharts v3 (Radar / Bar breakdowns of opportunity factors)     │
│ • Offline Storage:     IndexedDB + localStorage SHA-keyed analysis cache               │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MACHINE LEARNING & EMBEDDING SUBSYSTEM                                                 │
│ • Model:               sentence-transformers/all-MiniLM-L6-v2 (ONNX quantized)        │
│ • Execution:           @huggingface/transformers v4 in dedicated Web Worker (WASM/GPU) │
│ • Taxonomy:            10 Canonical Root Cause Categories with Qualitative Match Bands │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ BACKEND APPLICATION SERVER & SERVICES                                                  │
│ • Runtime:             Node.js 22 LTS with tsx execution engine                         │
│ • HTTP Server:         Express 4.21 (Unified server mounting Vite middlewares in dev)  │
│ • API Validation:      Zod 4 schema validation across all request & response boundaries │
│ • Primary AI Engine:   Coarena API (deepseek-v4-1-flash-1017 OpenAI-compatible client) │
│ • GitHub API Client:   Authenticated REST v3 client with ETag / 304 conditional cache  │
│ • Patch & Archive:     diff v9 (Unified diff generation) & jszip v3 (ZIP bundling)     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Setup & Installation Guide

### Prerequisites
- **Node.js** `20.x` or `22.x`
- **npm** `10.x` or higher

### 1. Clone & Install
```bash
git clone https://github.com/your-username/thaw.git
cd thaw
npm install
```

### 2. Environment Configuration
Create a `.env` file from the provided `.env.example`:
```bash
cp .env.example .env
```

Configure your environment variables:
```env
# Primary AI Provider (Coarena OpenAI-compatible endpoint)
AI_PROVIDER=coarena
COARENA_API_KEY=your_coarena_api_key_here
COARENA_MODEL=deepseek-v4-1-flash-1017

# GitHub Personal Access Token (Read-only, no scopes needed, grants 5,000 req/hr)
GITHUB_TOKEN=your_github_pat_here

# Server Port
PORT=3000
```

> **💡 Zero-Secret Evaluation**: If `COARENA_API_KEY` is omitted, THAW operates in **Zero-Cost Local Mode** using browser ONNX embeddings and rule-based registry analytics. If `GITHUB_TOKEN` is omitted, THAW uses public GitHub access (60 req/hr) or the built-in offline demo showcase.

### 3. Launch Development Server
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

### 4. Production Build
```bash
npm run build
npm run start
```

---

## 🧪 Comprehensive Test Suite (17/17 Passing)

THAW is thoroughly unit-tested across its mathematical scoring engine, semantic taxonomy, Git patch generators, PEP 440 resolver, and security path sanitizers.

Run the test suite:
```bash
npx tsx --test src/**/*.test.ts src/**/**/*.test.ts src/**/**/**/*.test.ts
```

```text
TAP version 13
# Subtest: computeOpportunityBreakdown sums factors transparently out of 100 with non-probability disclaimer
ok 1 - computeOpportunityBreakdown sums factors transparently out of 100
# Subtest: buildDeterministicDiagnostic avoids fabricating compatibility claims and avoids blind major bumps
ok 2 - buildDeterministicDiagnostic avoids fabricating compatibility claims
# Subtest: deterministic remix and demo engine produce complete zero-API-key outputs
ok 3 - deterministic remix and demo engine produce complete zero-API-key outputs
# Subtest: taxonomy covers all 10 required categories and maps qualitative similarity bands
ok 4 - taxonomy covers all 10 required categories and maps qualitative similarity bands
# Subtest: rankCategoriesFromEmbeddings returns UNCERTAIN when evidence is sparse or similarity low
ok 5 - rankCategoriesFromEmbeddings returns UNCERTAIN when evidence is sparse
# Subtest: classifyRepositoryRuleBased detects deprecated dependencies deterministically
ok 6 - classifyRepositoryRuleBased detects deprecated dependencies deterministically
# Subtest: sixMonthCutoff calculates dynamic 6-month threshold correctly
ok 7 - sixMonthCutoff calculates dynamic 6-month threshold correctly
# Subtest: parsePackageJsonDependencies distinguishes declared ranges from resolved lockfile versions
ok 8 - parsePackageJsonDependencies distinguishes declared ranges from resolved lockfile versions
# Subtest: compressForensicPayload enforces strict size limits and redacts secrets
ok 9 - compressForensicPayload enforces strict size limits and redacts secrets
# Subtest: assembleDeterministicPatch generates verified unified diff and ZIP archive with dependency-audit.json
ok 10 - assembleDeterministicPatch generates verified unified diff and ZIP archive
# Subtest: assembleDeterministicPatch rejects base blob SHA mismatch and invalid JSON
ok 11 - assembleDeterministicPatch rejects base blob SHA mismatch
# Subtest: parsePep440 and comparePep440 order Python versions accurately
ok 12 - parsePep440 and comparePep440 order Python versions accurately
# Subtest: satisfiesPep440Specifier evaluates ~=, >=, <, and == clauses
ok 13 - satisfiesPep440Specifier evaluates ~=, >=, <, and == clauses
# Subtest: maxSatisfyingPep440 picks highest stable version matching specifier
ok 14 - maxSatisfyingPep440 picks highest stable version matching specifier
# Subtest: validatePatchFilePath rejects traversal, absolute, secret, workflow, and lockfile paths
ok 15 - validatePatchFilePath rejects traversal, absolute, secret, workflow, and lockfile paths
# Subtest: redactSecrets redacts API keys, GitHub tokens, and DB passwords without false positives on env lookups
ok 16 - redactSecrets redacts API keys, GitHub tokens, and DB passwords
# Subtest: validateGitHubUsername and sanitizeExternalUrl enforce strict formats
ok 17 - validateGitHubUsername and sanitizeExternalUrl enforce strict formats
1..17
# tests 17 | pass 17 | fail 0 | cancelled 0 | duration_ms 1184.21
```

---

## 📡 API Endpoints & cURL Examples

All backend services are exposed under `/api` and validated via Zod schemas:

### 1. Test AI Connection
```bash
curl -X POST http://localhost:3000/api/ai/test
```
```json
{
  "connected": true,
  "provider": "coarena",
  "model": "deepseek-v4-1-flash-1017",
  "latencyMs": 482,
  "testedAt": "2026-11-28T22:30:00.000Z"
}
```

### 2. Verify Authenticated GitHub Rate Limit
```bash
curl -X GET http://localhost:3000/api/github/rate-limit
```
```json
{
  "authenticated": true,
  "limit": 5000,
  "remaining": 4994,
  "used": 6,
  "reset": 1795900000,
  "resource": "core"
}
```

### 3. Scan a GitHub Profile for Inactive Repositories
```bash
curl -X POST http://localhost:3000/api/scan \
  -H "Content-Type: application/json" \
  -d '{"username": "octocat", "maxPages": 1}'
```

### 4. Analyze a Repository (Live AI with Fallback)
```bash
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "thaw-showcase/neural-style-web",
    "mode": "DEMO"
  }'
```

### 5. Download Revival Patch Package (ZIP)
```bash
curl -X POST http://localhost:3000/api/patch \
  -H "Content-Type: application/json" \
  -d '{
    "forensics": { ... },
    "diagnostic": { ... },
    "format": "zip"
  }' --output thaw-revival.zip
```

---

## 📂 Repository File Map

```text
├── server.ts                             # Unified Express + Vite development and production server
├── index.html                            # HTML entry point with metadata and fonts
├── package.json                          # Dependencies and lifecycle scripts
├── tsconfig.json                         # Strict TypeScript configuration
├── .env.example                          # Environment variable template
└── src/
    ├── main.tsx                          # React entry point
    ├── App.tsx                           # Master application controller and state orchestrator
    ├── index.css                         # Tailwind CSS v4 styling rules
    ├── types/                            # Type definitions (Diagnostic, Repository, Patch)
    │   ├── diagnostic.ts                 # Diagnostic models, 10-category causes, and verdicts
    │   ├── repository.ts                 # GitHub schemas, tree representations, rate limit models
    │   └── patch.ts                      # Patch manifests, unified diffs, and bundle definitions
    ├── lib/
    │   ├── ml/                           # Browser ML engine & vector classification
    │   │   ├── engine.ts                 # ML worker supervisor and state machine
    │   │   ├── worker.ts                 # Dedicated Web Worker hosting ONNX model
    │   │   └── taxonomy.ts               # 10 cause taxonomy definitions & semantic ranker
    │   ├── forensic/                     # Scoring and remix synthesizers
    │   │   ├── scoring.ts                # 100-point opportunity scoring formula
    │   │   └── remix.ts                  # Deterministic dual-repo architecture generator
    │   └── cache/
    │       └── analysis-cache.ts         # IndexedDB + localStorage SHA-keyed analysis cache
    ├── server/
    │   ├── routes.ts                     # Central Express router with Zod schema guards
    │   └── lib/
    │       ├── ai/                       # AI service layer
    │       │   ├── coarena.ts            # Official Coarena Chat Completion client
    │       │   ├── analyzeRepository.ts  # Forensic prompt generator and schema validator
    │       │   └── provider.ts           # Central provider router and latency test endpoint
    │       ├── github/                   # GitHub REST integration
    │       │   ├── client.ts             # Central client with Bearer auth and ETag caching
    │       │   ├── commits.ts            # Recent commit extractor (bounded to 5 commits)
    │       │   ├── tree.ts               # Git Tree recursive traversal
    │       │   ├── manifests.ts          # Package manifest & README parser
    │       │   └── compression.ts        # Forensic payload compression & secret redaction
    │       ├── registry/                 # Package registry telemetry
    │       │   ├── inspect.ts            # Unified registry dispatcher
    │       │   ├── npm.ts                # npmjs.org client with semver range satisfaction
    │       │   ├── pypi.ts               # PyPI client with PEP 440 engine
    │       │   ├── pep440.ts             # Custom Python PEP 440 parser & specifier matcher
    │       │   └── cargo.ts              # crates.io crate metadata client
    │       ├── patch/                    # Revival patch assembly
    │       │   ├── generate.ts           # Unified diff assembler with blob SHA verification
    │       │   └── package.ts            # ZIP archive bundler (JSZip)
    │       ├── security/                 # Security boundary enforcement
    │       │   ├── sanitize.ts           # Secret scrubbers and GitHub username validators
    │       │   └── paths.ts              # Traversal, secret, and lockfile path blocklists
    │       └── demo/                     # Offline zero-API-key showcase engine
    │           ├── demo-engine.ts        # Mock forensic runner for showcase fixtures
    │           └── fixtures.ts           # Comprehensive offline repository fixtures
    └── components/
        ├── search/                       # Landing hero and profile search inputs
        ├── cold-storage/                 # Filterable repository discovery grid
        ├── investigation/                # Autopsy report, ecosystem delta, and opportunity breakdown
        ├── diff-viewer/                  # Side-by-side & unified syntax-highlighted diff viewer
        ├── patch/                        # Revival patch studio and ZIP download drawer
        ├── remix/                        # Dual-repository 12-hour MVP architecture studio
        └── layout/                       # Sticky header and real-time AI/GitHub status bar
```

---

## ⚖️ License

Distributed under the **MIT License**. See `LICENSE` for more information.

---

<div align="center">

**Built with pride for the Hackathon.**
*Reviving dead code. Unlocking frozen ideas.*

</div>
