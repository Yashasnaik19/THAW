import type {
  AnalyzeResponse,
  RemixConcept,
  ThawDiagnosticResult,
} from '../../../types/diagnostic.ts';
import type {
  CompressedForensicsPayload,
  RepositoryCardData,
  ScanResponse,
} from '../../../types/repository.ts';
import type { OriginalFileSnapshot } from '../patch/generate.ts';
import { buildRemixMarkdown } from '../../../lib/forensic/remix.ts';
import { OPPORTUNITY_SCORE_DISCLAIMER } from '../../../lib/forensic/scoring.ts';

const DEMO_OWNER = 'thaw-showcase';

const DEMO_REPOS: RepositoryCardData[] = [
  {
    id: 901001,
    name: 'podcast-feed-harvester',
    full_name: `${DEMO_OWNER}/podcast-feed-harvester`,
    owner: DEMO_OWNER,
    description:
      'CLI & web collector for turning public RSS podcast show notes into validated JSON field summaries.',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2022-09-12T09:15:00Z',
    updated_at: '2023-11-18T16:40:00Z',
    pushed_at: '2023-11-18T16:40:00Z',
    last_default_branch_commit_at: '2023-11-18T16:40:00Z',
    last_commit_sha: 'a4f8c12e9b71d3058a24c9e1b6f3d09a81e2c417',
    last_commit_message: 'WIP: regex fallback when deprecated request stream drops RSS redirect',
    stargazers_count: 34,
    forks_count: 4,
    open_issues_count: 3,
    archived: false,
    disabled: false,
    fork: false,
    html_url: `https://github.com/${DEMO_OWNER}/podcast-feed-harvester`,
    topics: ['rss', 'podcast', 'typescript'],
    stale_candidate: true,
    stale_label: 'POTENTIAL COLD REPOSITORY',
    inactivity_months: 36,
    inactivity_label: '3 yrs inactive',
    mode: 'DEMO',
  },
  {
    id: 901002,
    name: 'campus-qr-checkin',
    full_name: `${DEMO_OWNER}/campus-qr-checkin`,
    owner: DEMO_OWNER,
    description:
      'Rotating QR attendance check-in API built with Express and HMAC session tokens.',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2024-01-09T11:00:00Z',
    updated_at: '2024-06-22T14:12:00Z',
    pushed_at: '2024-06-22T14:12:00Z',
    last_default_branch_commit_at: '2024-06-22T14:12:00Z',
    last_commit_sha: '7c21b9e0d3a5f64e219b8c74a0e1d5f3210a8b4e',
    last_commit_message: 'Add HMAC rotating token validation for lecture halls',
    stargazers_count: 19,
    forks_count: 2,
    open_issues_count: 1,
    archived: false,
    disabled: false,
    fork: false,
    html_url: `https://github.com/${DEMO_OWNER}/campus-qr-checkin`,
    topics: ['qr', 'attendance', 'express'],
    stale_candidate: true,
    stale_label: 'POTENTIAL COLD REPOSITORY',
    inactivity_months: 29,
    inactivity_label: '2y 5m inactive',
    mode: 'DEMO',
  },
  {
    id: 901003,
    name: 'cohort-pulse-analytics',
    full_name: `${DEMO_OWNER}/cohort-pulse-analytics`,
    owner: DEMO_OWNER,
    description:
      'Student engagement & attendance trend dashboard built with React and Recharts.',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2024-02-02T15:20:00Z',
    updated_at: '2024-07-11T19:05:00Z',
    pushed_at: '2024-07-11T19:05:00Z',
    last_default_branch_commit_at: '2024-07-11T19:05:00Z',
    last_commit_sha: '5e98a11c4b23f770a19d4e8c331b0a7e92c4d118',
    last_commit_message: 'Dashboard charts work with CSV upload; waiting on live check-in feed',
    stargazers_count: 27,
    forks_count: 3,
    open_issues_count: 2,
    archived: false,
    disabled: false,
    fork: false,
    html_url: `https://github.com/${DEMO_OWNER}/cohort-pulse-analytics`,
    topics: ['analytics', 'recharts', 'education'],
    stale_candidate: true,
    stale_label: 'POTENTIAL COLD REPOSITORY',
    inactivity_months: 28,
    inactivity_label: '2y 4m inactive',
    mode: 'DEMO',
  },
  {
    id: 901004,
    name: 'legacy-webgl-shader-lab',
    full_name: `${DEMO_OWNER}/legacy-webgl-shader-lab`,
    owner: DEMO_OWNER,
    description:
      'Experimental custom physics shader playground tied to an unmaintained WebGL1 C++ wasm bridge.',
    language: 'C++',
    default_branch: 'master',
    created_at: '2022-04-04T08:10:00Z',
    updated_at: '2022-11-19T21:45:00Z',
    pushed_at: '2022-11-19T21:45:00Z',
    last_default_branch_commit_at: '2022-11-19T21:45:00Z',
    last_commit_sha: '1d04f9a2c8e7b113d92a4c6e0f8b2d3c4e5f6a70',
    last_commit_message: 'Broken wasm memory alignment on Safari WebGL1 context loss',
    stargazers_count: 11,
    forks_count: 0,
    open_issues_count: 4,
    archived: true,
    disabled: false,
    fork: false,
    html_url: `https://github.com/${DEMO_OWNER}/legacy-webgl-shader-lab`,
    topics: ['webgl1', 'emscripten', 'shaders'],
    stale_candidate: true,
    stale_label: 'POTENTIAL COLD REPOSITORY',
    inactivity_months: 48,
    inactivity_label: '4 yrs inactive',
    mode: 'DEMO',
  },
];

const CASE_A_PKG_ORIGINAL = `{
  "name": "podcast-feed-harvester",
  "version": "0.4.2",
  "type": "module",
  "engines": {
    "node": ">=18"
  },
  "scripts": {
    "build": "tsc",
    "start": "node dist/harvester.js"
  },
  "dependencies": {
    "request": "^2.88.2",
    "fast-xml-parser": "^3.21.1",
    "zod": "^3.21.4"
  },
  "devDependencies": {
    "typescript": "^5.0.4"
  }
}
`;

const CASE_A_SRC_ORIGINAL = `import request from 'request';
import parser from 'fast-xml-parser';
import { z } from 'zod';

const EpisodeSchema = z.object({
  title: z.string(),
  audioUrl: z.string().url(),
  summary: z.string(),
});

export async function harvestFeed(feedUrl: string) {
  const xml: string = await new Promise((resolve, reject) => {
    request(feedUrl, { timeout: 5000 }, (err, res, body) => {
      if (err) return reject(err);
      if (!res || res.statusCode >= 400) return reject(new Error('HTTP fetch failed'));
      resolve(body);
    });
  });

  // Fragile legacy v3 parser flags before v4 XMLParser class
  const parsed = parser.parse(xml, { ignoreAttributes: false });
  const item = parsed?.rss?.channel?.item?.[0];
  return EpisodeSchema.parse({
    title: item?.title ?? '',
    audioUrl: item?.enclosure?.['@_url'] ?? '',
    summary: item?.description ?? '',
  });
}
`;

const DEMO_FORENSICS: Record<string, CompressedForensicsPayload> = {
  [`${DEMO_OWNER}/podcast-feed-harvester`]: {
    repository: {
      full_name: `${DEMO_OWNER}/podcast-feed-harvester`,
      owner: DEMO_OWNER,
      name: 'podcast-feed-harvester',
      description: DEMO_REPOS[0].description,
      language: 'TypeScript',
      default_branch: 'main',
      created_at: DEMO_REPOS[0].created_at,
      pushed_at: DEMO_REPOS[0].pushed_at,
      last_default_branch_commit_at: DEMO_REPOS[0].last_default_branch_commit_at,
      base_commit_sha: DEMO_REPOS[0].last_commit_sha,
      archived: false,
      stargazers_count: 34,
      html_url: DEMO_REPOS[0].html_url,
    },
    analysis_reference_date: new Date().toISOString(),
    readme_excerpt:
      '# Podcast Feed Harvester\n\nExtracts RSS episode summaries into validated JSON.\n\n## Known Blocker\nUses deprecated `request@2.88.2` callback wrapper and `fast-xml-parser@3.x`; redirects and OpenSSL TLS handshakes fail intermittently on modern Node LTS.',
    readme_truncated: false,
    recent_commits: [
      {
        sha: 'a4f8c12e9b71d3058a24c9e1b6f3d09a81e2c417',
        date: '2023-11-18T16:40:00Z',
        message: 'WIP: regex fallback when deprecated request stream drops RSS redirect',
        author_name: 'Demo Maintainer',
        changed_files: ['src/harvester.ts'],
      },
      {
        sha: '91e3b44a2c0f8d123e77b6a1c8d9e0f234567890',
        date: '2023-11-10T10:15:00Z',
        message: 'Add Zod validation around parsed episode metadata',
        author_name: 'Demo Maintainer',
        changed_files: ['src/harvester.ts', 'package.json'],
      },
    ],
    tree_summary: {
      total_entries: 5,
      truncated: false,
      paths: ['package.json', 'package-lock.json', 'tsconfig.json', 'README.md', 'src/harvester.ts'],
      blob_shas: {
        'package.json': 'b111111111111111111111111111111111111111',
        'src/harvester.ts': 'c222222222222222222222222222222222222222',
      },
    },
    manifests: [
      {
        path: 'package.json',
        blob_sha: 'b111111111111111111111111111111111111111',
        content: CASE_A_PKG_ORIGINAL,
        truncated: false,
      },
    ],
    dependencies: [
      {
        name: 'request',
        declared_version: '^2.88.2',
        resolved_version: '2.88.2',
        source_manifest: 'package.json',
        lockfile_used: 'package-lock.json',
        section: 'dependencies',
      },
      {
        name: 'fast-xml-parser',
        declared_version: '^3.21.1',
        resolved_version: '3.21.1',
        source_manifest: 'package.json',
        lockfile_used: 'package-lock.json',
        section: 'dependencies',
      },
      {
        name: 'zod',
        declared_version: '^3.21.4',
        resolved_version: '3.21.4',
        source_manifest: 'package.json',
        lockfile_used: 'package-lock.json',
        section: 'dependencies',
      },
    ],
    lockfiles_detected: ['package-lock.json'],
    source_snippets: [
      {
        path: 'src/harvester.ts',
        blob_sha: 'c222222222222222222222222222222222222222',
        content: CASE_A_SRC_ORIGINAL,
        reason_selected: 'Primary RSS fetch & XML parsing entry point',
        truncated: false,
      },
    ],
    open_issues_titles: [
      'request@2.88.2 is deprecated and triggers TLS warning on Node 20+',
      'Upgrade fast-xml-parser to v4 XMLParser API',
    ],
    payload_bytes: 3180,
    secrets_redacted_count: 0,
  },
  [`${DEMO_OWNER}/campus-qr-checkin`]: {
    repository: {
      full_name: `${DEMO_OWNER}/campus-qr-checkin`,
      owner: DEMO_OWNER,
      name: 'campus-qr-checkin',
      description: DEMO_REPOS[1].description,
      language: 'TypeScript',
      default_branch: 'main',
      created_at: DEMO_REPOS[1].created_at,
      pushed_at: DEMO_REPOS[1].pushed_at,
      last_default_branch_commit_at: DEMO_REPOS[1].last_default_branch_commit_at,
      base_commit_sha: DEMO_REPOS[1].last_commit_sha,
      archived: false,
      stargazers_count: 19,
      html_url: DEMO_REPOS[1].html_url,
    },
    analysis_reference_date: new Date().toISOString(),
    readme_excerpt:
      '# Campus QR Check-In\n\nGenerates 30-second rotating HMAC QR codes for classroom attendance verification and stores check-in logs in SQLite.',
    readme_truncated: false,
    recent_commits: [
      {
        sha: '7c21b9e0d3a5f64e219b8c74a0e1d5f3210a8b4e',
        date: '2024-06-22T14:12:00Z',
        message: 'Add HMAC rotating token validation for lecture halls',
        author_name: 'Demo Maintainer',
        changed_files: ['src/tokens.ts'],
      },
    ],
    tree_summary: {
      total_entries: 4,
      truncated: false,
      paths: ['package.json', 'README.md', 'src/server.ts', 'src/tokens.ts'],
      blob_shas: {
        'package.json': 'd333333333333333333333333333333333333333',
      },
    },
    manifests: [
      {
        path: 'package.json',
        blob_sha: 'd333333333333333333333333333333333333333',
        content: '{"name":"campus-qr-checkin","scripts":{"build":"tsc"},"dependencies":{"express":"^4.19.2","qrcode":"^1.5.3"}}',
        truncated: false,
      },
    ],
    dependencies: [
      {
        name: 'express',
        declared_version: '^4.19.2',
        resolved_version: null,
        source_manifest: 'package.json',
        lockfile_used: null,
        section: 'dependencies',
      },
      {
        name: 'qrcode',
        declared_version: '^1.5.3',
        resolved_version: null,
        source_manifest: 'package.json',
        lockfile_used: null,
        section: 'dependencies',
      },
    ],
    lockfiles_detected: [],
    source_snippets: [],
    open_issues_titles: ['Need cohort-level dashboard UI to visualize attendance drop-off'],
    payload_bytes: 1620,
    secrets_redacted_count: 0,
  },
  [`${DEMO_OWNER}/cohort-pulse-analytics`]: {
    repository: {
      full_name: `${DEMO_OWNER}/cohort-pulse-analytics`,
      owner: DEMO_OWNER,
      name: 'cohort-pulse-analytics',
      description: DEMO_REPOS[2].description,
      language: 'TypeScript',
      default_branch: 'main',
      created_at: DEMO_REPOS[2].created_at,
      pushed_at: DEMO_REPOS[2].pushed_at,
      last_default_branch_commit_at: DEMO_REPOS[2].last_default_branch_commit_at,
      base_commit_sha: DEMO_REPOS[2].last_commit_sha,
      archived: false,
      stargazers_count: 27,
      html_url: DEMO_REPOS[2].html_url,
    },
    analysis_reference_date: new Date().toISOString(),
    readme_excerpt:
      '# Cohort Pulse Analytics\n\nVisualizes student attendance trends and early dropout flags using React + Recharts. Currently reads static CSV exports.',
    readme_truncated: false,
    recent_commits: [
      {
        sha: '5e98a11c4b23f770a19d4e8c331b0a7e92c4d118',
        date: '2024-07-11T19:05:00Z',
        message: 'Dashboard charts work with CSV upload; waiting on live check-in feed',
        author_name: 'Demo Maintainer',
        changed_files: ['src/charts/AttendanceChart.tsx'],
      },
    ],
    tree_summary: {
      total_entries: 4,
      truncated: false,
      paths: ['package.json', 'README.md', 'src/App.tsx', 'src/charts/AttendanceChart.tsx'],
      blob_shas: {
        'package.json': 'e444444444444444444444444444444444444444',
      },
    },
    manifests: [
      {
        path: 'package.json',
        blob_sha: 'e444444444444444444444444444444444444444',
        content: '{"name":"cohort-pulse-analytics","scripts":{"build":"vite build"},"dependencies":{"react":"^18.2.0","recharts":"^2.12.0"}}',
        truncated: false,
      },
    ],
    dependencies: [
      {
        name: 'react',
        declared_version: '^18.2.0',
        resolved_version: null,
        source_manifest: 'package.json',
        lockfile_used: null,
        section: 'dependencies',
      },
      {
        name: 'recharts',
        declared_version: '^2.12.0',
        resolved_version: null,
        source_manifest: 'package.json',
        lockfile_used: null,
        section: 'dependencies',
      },
    ],
    lockfiles_detected: [],
    source_snippets: [],
    open_issues_titles: ['Replace manual CSV import with real-time classroom attendance API'],
    payload_bytes: 1640,
    secrets_redacted_count: 0,
  },
  [`${DEMO_OWNER}/legacy-webgl-shader-lab`]: {
    repository: {
      full_name: `${DEMO_OWNER}/legacy-webgl-shader-lab`,
      owner: DEMO_OWNER,
      name: 'legacy-webgl-shader-lab',
      description: DEMO_REPOS[3].description,
      language: 'C++',
      default_branch: 'master',
      created_at: DEMO_REPOS[3].created_at,
      pushed_at: DEMO_REPOS[3].pushed_at,
      last_default_branch_commit_at: DEMO_REPOS[3].last_default_branch_commit_at,
      base_commit_sha: DEMO_REPOS[3].last_commit_sha,
      archived: true,
      stargazers_count: 11,
      html_url: DEMO_REPOS[3].html_url,
    },
    analysis_reference_date: new Date().toISOString(),
    readme_excerpt: null,
    readme_truncated: false,
    recent_commits: [
      {
        sha: '1d04f9a2c8e7b113d92a4c6e0f8b2d3c4e5f6a70',
        date: '2022-11-19T21:45:00Z',
        message: 'Broken wasm memory alignment on Safari WebGL1 context loss',
        author_name: 'Demo Maintainer',
        changed_files: ['src/physics_bridge.cpp'],
      },
    ],
    tree_summary: {
      total_entries: 3,
      truncated: false,
      paths: ['CMakeLists.txt', 'src/physics_bridge.cpp', 'shaders/fluid.frag'],
      blob_shas: {
        'CMakeLists.txt': 'f555555555555555555555555555555555555555',
      },
    },
    manifests: [],
    dependencies: [],
    lockfiles_detected: [],
    source_snippets: [],
    open_issues_titles: ['Custom Emscripten WebGL1 pointer alignment panics on Apple Silicon'],
    payload_bytes: 980,
    secrets_redacted_count: 0,
  },
};

const DEMO_DIAGNOSTICS: Record<string, ThawDiagnosticResult> = {
  [`${DEMO_OWNER}/podcast-feed-harvester`]: {
    verdict: 'THAW',
    opportunity_score: 86,
    opportunity_breakdown: {
      evidence_quality: {
        score: 24,
        max: 25,
        reason: 'README present, 2 recent commit(s), 1 manifest(s), 1 source snippet(s)',
      },
      dependency_maintenance: {
        score: 14,
        max: 20,
        reason: 'Lockfile present; 1 deprecated (request), 1 major drift (fast-xml-parser)',
      },
      configuration_health: {
        score: 16,
        max: 20,
        reason: 'build config detected, tsconfig.json, engines.node declared without .nvmrc',
      },
      upgrade_path: {
        score: 19,
        max: 20,
        reason: '3 registry/release citation(s) verified; semantic band: STRONG SEMANTIC MATCH',
      },
      reusable_structure: {
        score: 13,
        max: 15,
        reason: 'modular source directory, non-archived',
      },
      total: 86,
      disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
    },
    blocker_headline: 'Deprecated request@^2.88.2 dependency and fast-xml-parser@3.x drift block Node LTS maintenance',
    breakthrough_headline: 'Native Node 20+ fetch replaces deprecated request package alongside pinned .nvmrc runtime',
    research_verification_status: 'REGISTRY_VERIFIED',
    then_vs_now: {
      then_state:
        'In November 2023, the repo pinned deprecated request@^2.88.2 (resolved 2.88.2) and fast-xml-parser@3.21.1 without an .nvmrc runtime pin.',
      now_state:
        'Node 20 LTS ships built-in standards-compliant fetch() (removing request completely), while fast-xml-parser v4.5.x and zod v3.24+ resolve upstream defects.',
      proof_summary:
        'Verified against public npm Registry deprecation metadata and GitHub Release logs.',
      next_action:
        'Apply the safe .nvmrc runtime pin patch, review dependency-audit.json, and run npm install to regenerate lockfiles after upgrading fast-xml-parser.',
    },
    stall_forensics: {
      suspected_root_cause:
        'Deprecated npm package request@^2.88.2 and fast-xml-parser v3 drift.',
      cause_category: 'DEPRECATED_DEPENDENCY',
      forensic_status: 'EVIDENCE_CONFIRMED',
      supporting_evidence: [
        'package.json declares "request": "^2.88.2" (resolved 2.88.2 in package-lock.json), officially deprecated on npm.',
        'src/harvester.ts wraps legacy callback-based request() with manual Promise boilerplate.',
        'Open issue reports request deprecation warnings on Node 20+.',
      ],
      conflicting_evidence: [],
      semantic_band: 'STRONG SEMANTIC MATCH',
      classification_method: 'DEMO_FIXTURE',
      explanation:
        'Prepared demonstration fixture illustrating deprecated dependency detection, lockfile resolution, and conservative safe patching.',
    },
    package_intelligence: [
      {
        ecosystem: 'npm',
        package_name: 'request',
        declared_version: '^2.88.2',
        resolved_version: '2.88.2',
        latest_published_version: '2.88.2',
        latest_satisfying_range: '2.88.2',
        deprecated_notice: 'request has been deprecated, see https://github.com/request/request/issues/3142',
        release_date: '2020-02-11T00:00:00Z',
        repository_url: 'https://github.com/request/request',
        release_url: 'https://github.com/request/request/issues/3142',
        release_notes_excerpt: 'Package is officially deprecated; use native fetch or undici.',
        registry_url: 'https://registry.npmjs.org/request',
        version_drift: 'DEPRECATED',
        compatibility_statement: 'Deprecated on npm; replace with built-in Node 20+ fetch().',
      },
      {
        ecosystem: 'npm',
        package_name: 'fast-xml-parser',
        declared_version: '^3.21.1',
        resolved_version: '3.21.1',
        latest_published_version: '4.5.0',
        latest_satisfying_range: '3.21.1',
        deprecated_notice: null,
        release_date: '2024-09-10T00:00:00Z',
        repository_url: 'https://github.com/NaturalIntelligence/fast-xml-parser',
        release_url: 'https://github.com/NaturalIntelligence/fast-xml-parser/releases',
        release_notes_excerpt: 'v4 replaces static parser.parse() with new XMLParser() class.',
        registry_url: 'https://registry.npmjs.org/fast-xml-parser',
        version_drift: 'MAJOR_BEHIND',
        compatibility_statement: 'Breaking API change between v3 and v4; review migration guide before upgrading.',
      },
      {
        ecosystem: 'npm',
        package_name: 'zod',
        declared_version: '^3.21.4',
        resolved_version: '3.21.4',
        latest_published_version: '3.24.2',
        latest_satisfying_range: '3.24.2',
        deprecated_notice: null,
        release_date: '2025-01-15T00:00:00Z',
        repository_url: 'https://github.com/colinhacks/zod',
        release_url: 'https://github.com/colinhacks/zod/releases',
        release_notes_excerpt: null,
        registry_url: 'https://registry.npmjs.org/zod',
        version_drift: 'PATCH_MINOR',
        compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
      },
    ],
    ecosystem_delta: [
      {
        technology_name: 'request (npm)',
        ecosystem: 'npm',
        original_declared_version: '^2.88.2',
        resolved_version_if_known: '2.88.2',
        latest_satisfying_range: '2.88.2',
        current_relevant_version: '2.88.2 (Deprecated)',
        change_description: 'request has been officially deprecated on npm in favor of native fetch() / undici.',
        original_limitation: 'Callback-based HTTP client with unmaintained redirect and TLS handling.',
        modern_capability: 'Node 20+ ships global WHATWG fetch() with zero external dependencies.',
        release_date: '2020-02-11T00:00:00Z',
        compatibility_notes: 'Replace request() wrapper in src/harvester.ts with native fetch() and verify HTTP status codes.',
        source_urls: ['https://registry.npmjs.org/request', 'https://github.com/request/request/issues/3142'],
        evidence_strength: 'HIGH',
      },
      {
        technology_name: 'fast-xml-parser (npm)',
        ecosystem: 'npm',
        original_declared_version: '^3.21.1',
        resolved_version_if_known: '3.21.1',
        latest_satisfying_range: '3.21.1',
        current_relevant_version: '4.5.0',
        change_description: 'Major v4 release introduces XMLParser class and strict entity decoding.',
        original_limitation: 'Legacy v3 static parser.parse() API.',
        modern_capability: 'v4 XMLParser instance API with improved malformed feed tolerance.',
        release_date: '2024-09-10T00:00:00Z',
        compatibility_notes: 'Major upgrade requires migrating parser.parse() calls to new XMLParser().parse().',
        source_urls: ['https://registry.npmjs.org/fast-xml-parser'],
        evidence_strength: 'HIGH',
      },
    ],
    blocker_vs_fix_diff: [
      {
        path: '.nvmrc',
        operation: 'ADD',
        base_blob_sha: null,
        change_reason:
          'Add deterministic Node.js 20 LTS pin matching engines.node without modifying package.json or breaking lockfile consistency.',
        old_content_reference: '(new file)',
        proposed_new_content: '20\n',
        supporting_evidence: 'package.json declares engines.node=">=18" without .nvmrc',
        validation_steps: ['node -v', 'npm ci'],
      },
    ],
    first_executable_step: {
      command: 'npm ci && npm outdated',
      working_directory: '.',
      prerequisites: ['Node.js >= 20'],
      expected_result: 'Installs existing lockfile versions cleanly and lists fast-xml-parser + zod targets.',
      validation_command: 'npm run build',
    },
    patch_status: 'PATCH_READY',
    patch_unavailable_reason: null,
    grounding_citations: [
      {
        url: 'https://registry.npmjs.org/request',
        title: 'request (npm) registry metadata',
        domain: 'registry.npmjs.org',
        verified: true,
      },
      {
        url: 'https://registry.npmjs.org/fast-xml-parser',
        title: 'fast-xml-parser (npm) registry metadata',
        domain: 'registry.npmjs.org',
        verified: true,
      },
      {
        url: 'https://registry.npmjs.org/zod',
        title: 'zod (npm) registry metadata',
        domain: 'registry.npmjs.org',
        verified: true,
      },
    ],
  },
  [`${DEMO_OWNER}/campus-qr-checkin`]: {
    verdict: 'REMIX',
    opportunity_score: 58,
    opportunity_breakdown: {
      evidence_quality: { score: 17, max: 25, reason: 'README present, 1 commit, package.json present' },
      dependency_maintenance: { score: 10, max: 20, reason: 'No lockfile; 0 deprecated, 2/2 current/minor' },
      configuration_health: { score: 12, max: 20, reason: 'build config detected, no runtime pin' },
      upgrade_path: { score: 10, max: 20, reason: '2 registry citations; semantic band: POSSIBLE MATCH' },
      reusable_structure: { score: 9, max: 15, reason: 'modular source directory, non-archived' },
      total: 58,
      disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
    },
    blocker_headline: 'Complete backend QR token API lacking a companion analytics frontend',
    breakthrough_headline: 'Strong Remix candidate when paired with cohort-pulse-analytics',
    research_verification_status: 'REGISTRY_VERIFIED',
    then_vs_now: {
      then_state:
        'Stopped in June 2024 after HMAC rotating QR check-in endpoints worked, lacking a frontend analytics consumer.',
      now_state:
        'Express 4.x and qrcode remain supported on npm; the gap is product integration rather than a broken package.',
      proof_summary: 'Verified Express and qrcode registry metadata; zero deprecated packages detected.',
      next_action: 'Pair with cohort-pulse-analytics in Remix Studio to synthesize one complete attendance MVP.',
    },
    stall_forensics: {
      suspected_root_cause:
        'Backend check-in service lacked a visual reporting frontend (open issue requests cohort attendance dashboard).',
      cause_category: 'MISSING_IMPLEMENTATION',
      forensic_status: 'SUPPORTED_HYPOTHESIS',
      supporting_evidence: [
        'Open issue: "Need cohort-level dashboard UI to visualize attendance drop-off".',
        'Repository contains Express API routes without frontend views.',
      ],
      conflicting_evidence: ['No lockfile detected; resolved versions unverified from GitHub alone.'],
      semantic_band: 'POSSIBLE MATCH',
      classification_method: 'DEMO_FIXTURE',
      explanation:
        'No underlying library deprecation exists; the repository works best as a reusable backend module inside a Remix.',
    },
    package_intelligence: [
      {
        ecosystem: 'npm',
        package_name: 'express',
        declared_version: '^4.19.2',
        resolved_version: null,
        latest_published_version: '4.21.2',
        latest_satisfying_range: '4.21.2',
        deprecated_notice: null,
        release_date: '2024-12-01T00:00:00Z',
        repository_url: 'https://github.com/expressjs/express',
        release_url: 'https://github.com/expressjs/express/releases',
        release_notes_excerpt: null,
        registry_url: 'https://registry.npmjs.org/express',
        version_drift: 'PATCH_MINOR',
        compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
      },
      {
        ecosystem: 'npm',
        package_name: 'qrcode',
        declared_version: '^1.5.3',
        resolved_version: null,
        latest_published_version: '1.5.4',
        latest_satisfying_range: '1.5.4',
        deprecated_notice: null,
        release_date: '2024-08-18T00:00:00Z',
        repository_url: 'https://github.com/soldair/node-qrcode',
        release_url: null,
        release_notes_excerpt: null,
        registry_url: 'https://registry.npmjs.org/qrcode',
        version_drift: 'PATCH_MINOR',
        compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
      },
    ],
    ecosystem_delta: [],
    blocker_vs_fix_diff: [],
    first_executable_step: {
      command: 'npm install && node --check src/server.ts',
      working_directory: '.',
      prerequisites: ['Node.js >= 18'],
      expected_result: 'Confirms existing QR check-in Express server boots cleanly.',
      validation_command: 'npm run build',
    },
    patch_status: 'NO_SAFE_PATCH',
    patch_unavailable_reason:
      'Repository has no broken dependency blocker; pair it in Remix Studio rather than patching.',
    grounding_citations: [
      {
        url: 'https://registry.npmjs.org/express',
        title: 'express (npm) registry metadata',
        domain: 'registry.npmjs.org',
        verified: true,
      },
    ],
  },
  [`${DEMO_OWNER}/cohort-pulse-analytics`]: {
    verdict: 'REMIX',
    opportunity_score: 61,
    opportunity_breakdown: {
      evidence_quality: { score: 17, max: 25, reason: 'README present, 1 commit, package.json present' },
      dependency_maintenance: { score: 11, max: 20, reason: 'No lockfile; 1 current/minor, 1 major update optional' },
      configuration_health: { score: 13, max: 20, reason: 'Vite build script detected, no runtime pin' },
      upgrade_path: { score: 11, max: 20, reason: '2 registry citations; semantic band: POSSIBLE MATCH' },
      reusable_structure: { score: 9, max: 15, reason: 'modular source directory, non-archived' },
      total: 61,
      disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
    },
    blocker_headline: 'CSV-only visualization frontend waiting on live ingestion API',
    breakthrough_headline: 'Ideal companion frontend for campus-qr-checkin in Remix Mode',
    research_verification_status: 'REGISTRY_VERIFIED',
    then_vs_now: {
      then_state:
        'Frontend charts worked against static CSVs in July 2024, stalled waiting for a live check-in feed.',
      now_state:
        'React 18 and Recharts 2.x continue to operate cleanly; no external dependency failure prevents execution.',
      proof_summary: 'Open issue and commit history show missing ingestion source rather than package breakage.',
      next_action: 'Select with campus-qr-checkin in Remix Studio to generate a unified 12-hour MVP.',
    },
    stall_forensics: {
      suspected_root_cause:
        'Visualization layer was built independently of a real-time attendance capture backend.',
      cause_category: 'MISSING_IMPLEMENTATION',
      forensic_status: 'SUPPORTED_HYPOTHESIS',
      supporting_evidence: [
        'Last commit: "Dashboard charts work with CSV upload; waiting on live check-in feed".',
        'Open issue asks to replace CSV import with classroom attendance API.',
      ],
      conflicting_evidence: ['No lockfile detected; resolved versions unverified.'],
      semantic_band: 'POSSIBLE MATCH',
      classification_method: 'DEMO_FIXTURE',
      explanation:
        'Standalone dashboard lacks live data ingestion; combining with a check-in service unlocks immediate utility.',
    },
    package_intelligence: [
      {
        ecosystem: 'npm',
        package_name: 'react',
        declared_version: '^18.2.0',
        resolved_version: null,
        latest_published_version: '19.0.0',
        latest_satisfying_range: '18.3.1',
        deprecated_notice: null,
        release_date: '2024-12-05T00:00:00Z',
        repository_url: 'https://github.com/facebook/react',
        release_url: 'https://github.com/facebook/react/releases',
        release_notes_excerpt: null,
        registry_url: 'https://registry.npmjs.org/react',
        version_drift: 'MAJOR_BEHIND',
        compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
      },
      {
        ecosystem: 'npm',
        package_name: 'recharts',
        declared_version: '^2.12.0',
        resolved_version: null,
        latest_published_version: '2.15.0',
        latest_satisfying_range: '2.15.0',
        deprecated_notice: null,
        release_date: '2024-12-12T00:00:00Z',
        repository_url: 'https://github.com/recharts/recharts',
        release_url: null,
        release_notes_excerpt: null,
        registry_url: 'https://registry.npmjs.org/recharts',
        version_drift: 'PATCH_MINOR',
        compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
      },
    ],
    ecosystem_delta: [],
    blocker_vs_fix_diff: [],
    first_executable_step: {
      command: 'npm install && npm run build',
      working_directory: '.',
      prerequisites: ['Node.js >= 18'],
      expected_result: 'Builds existing Recharts frontend.',
      validation_command: 'npm run build',
    },
    patch_status: 'NO_SAFE_PATCH',
    patch_unavailable_reason:
      'No technical library blocker detected; recommended for Remix Studio with campus-qr-checkin.',
    grounding_citations: [
      {
        url: 'https://registry.npmjs.org/recharts',
        title: 'recharts (npm) registry metadata',
        domain: 'registry.npmjs.org',
        verified: true,
      },
    ],
  },
  [`${DEMO_OWNER}/legacy-webgl-shader-lab`]: {
    verdict: 'LET_REST',
    opportunity_score: 21,
    opportunity_breakdown: {
      evidence_quality: { score: 9, max: 25, reason: 'no README, 1 commit, 0 manifests' },
      dependency_maintenance: { score: 4, max: 20, reason: 'No supported dependency manifest inspected' },
      configuration_health: { score: 2, max: 20, reason: 'archived repo, no build manifest verified' },
      upgrade_path: { score: 2, max: 20, reason: 'Classification band: INSUFFICIENT EVIDENCE' },
      reusable_structure: { score: 4, max: 15, reason: 'archived repo, no test suite' },
      total: 21,
      disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
    },
    blocker_headline: 'Archived C++/Emscripten WebGL1 alignment failure with missing manifests and README',
    breakthrough_headline: 'No safe automated patch: custom native shader bridge lacks reproducible context',
    research_verification_status: 'LOCAL_EVIDENCE_ONLY',
    then_vs_now: {
      then_state:
        'Archived in Nov 2022 after Safari WebGL1 context-loss wasm memory panics; no README or dependency manifest exists.',
      now_state:
        'Migrating an undocumented custom C++ WebGL1 pointer bridge requires a manual rewrite rather than automated dependency patching.',
      proof_summary:
        'Local tree inspection shows missing manifests, missing README, and archived status.',
      next_action:
        'Let this repository rest or inspect CMakeLists.txt manually before starting a fresh implementation.',
    },
    stall_forensics: {
      suspected_root_cause:
        'Custom C++/Emscripten WebGL1 wasm bridge crashes on context loss, compounded by missing README and dependency manifests.',
      cause_category: 'UNCERTAIN',
      forensic_status: 'NOT_DETERMINABLE',
      supporting_evidence: [
        'Repository is archived and has no README or supported package manifest.',
        'Last commit cites Safari WebGL1 wasm memory alignment panic in src/physics_bridge.cpp.',
      ],
      conflicting_evidence: [
        'Source file src/physics_bridge.cpp and toolchain version pins were not available in sufficient detail to verify a safe fix.',
      ],
      semantic_band: 'INSUFFICIENT EVIDENCE',
      classification_method: 'DEMO_FIXTURE',
      explanation:
        'Without build toolchain pins or full C++ shader source verification, generating an automated patch would fabricate unverified edits.',
    },
    package_intelligence: [],
    ecosystem_delta: [],
    blocker_vs_fix_diff: [],
    first_executable_step: {
      command: 'cat CMakeLists.txt && emcc --version',
      working_directory: '.',
      prerequisites: ['Emscripten SDK installed locally'],
      expected_result: 'Reveals target C++ standard and compiler flags before deciding on a rewrite.',
      validation_command: 'cmake --version',
    },
    patch_status: 'NO_SAFE_PATCH',
    patch_unavailable_reason:
      'Automatic patch unavailable: insufficient verified source context. Custom C++ WebGL1 bridge requires manual architectural rewrite.',
    grounding_citations: [],
  },
};

export function getDemoScanResponse(): ScanResponse {
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - 6);

  return {
    profile: {
      login: DEMO_OWNER,
      name: 'THAW Curated Showcase',
      avatar_url: '',
      html_url: 'https://github.com',
      type: 'Organization',
      public_repos: DEMO_REPOS.length,
      bio: 'Prepared offline demonstration fixtures illustrating Case A (THAW), Case B (REMIX pair), and Case C (LET REST).',
    },
    analysis_date: now.toISOString(),
    cutoff_date: cutoff.toISOString(),
    total_public_repos_reported: DEMO_REPOS.length,
    repos_inspected: DEMO_REPOS.length,
    pages_fetched: 1,
    page_limit_reached: false,
    has_more_pages: false,
    next_page: null,
    repositories: DEMO_REPOS,
    rate_limit: null,
    mode: 'DEMO',
  };
}

export function getDemoAnalyzeResponse(fullName: string): AnalyzeResponse | null {
  const forensics = DEMO_FORENSICS[fullName];
  const diagnostic = DEMO_DIAGNOSTICS[fullName];
  if (!forensics || !diagnostic) {
    return null;
  }
  return {
    full_name: fullName,
    mode: 'DEMO',
    analyzed_at: new Date().toISOString(),
    forensics,
    diagnostic,
    rate_limit: null,
    analysis_source: 'DEMO_FIXTURE',
    engine_version: 'demo-fixture-v3',
    ml_backend: 'rule-based',
  };
}

export function getDemoOriginalFiles(fullName: string): Map<string, OriginalFileSnapshot> | null {
  if (fullName === `${DEMO_OWNER}/podcast-feed-harvester`) {
    return new Map<string, OriginalFileSnapshot>([
      [
        'package.json',
        {
          content: CASE_A_PKG_ORIGINAL,
          sha: 'b111111111111111111111111111111111111111',
        },
      ],
      [
        'src/harvester.ts',
        {
          content: CASE_A_SRC_ORIGINAL,
          sha: 'c222222222222222222222222222222222222222',
        },
      ],
    ]);
  }
  return new Map<string, OriginalFileSnapshot>();
}

export function getDemoForensics(fullName: string): CompressedForensicsPayload | null {
  return DEMO_FORENSICS[fullName] ?? null;
}

export function getDemoRemixConcept(repoA: string, repoB: string): RemixConcept {
  const core: Omit<RemixConcept, 'remix_markdown' | 'analysis_source'> = {
    proposed_application_name: 'PulseCheck Live',
    combined_problem_statement:
      'Merges rotating cryptographic QR check-ins from campus-qr-checkin with real-time cohort retention visualizations from cohort-pulse-analytics, eliminating manual CSV exports while flagging at-risk attendance drop-offs instantly.',
    reusable_modules_project_a: [
      'src/tokens.ts — 30-second rotating HMAC QR token generator and replay validator',
      'src/server.ts — Lightweight Express check-in ingestion endpoint',
    ],
    reusable_modules_project_b: [
      'src/charts/AttendanceChart.tsx — Recharts cohort time-series visualization',
      'src/App.tsx — Responsive lecturer dashboard shell and filter controls',
    ],
    features_to_discard: [
      'Manual CSV file upload parser in cohort-pulse-analytics',
      'Standalone raw SQLite dump endpoints in campus-qr-checkin',
    ],
    new_functionality_required: [
      'Unified /api/sessions/:id/live-stream endpoint feeding check-in counts directly to Recharts',
      'Cohort risk threshold rule highlighting students with 3+ missed sessions',
    ],
    suggested_architecture:
      'Single Express + Vite React TypeScript monorepo: Express serves HMAC QR generation/validation and aggregates check-in rows, while React polls or streams session attendance straight into Recharts.',
    recommended_stack: [
      'React 19 + TypeScript + Tailwind CSS',
      'Express + Node.js REST API',
      'Recharts for cohort attendance trends',
      'qrcode + Node crypto HMAC-SHA256',
    ],
    twelve_hour_implementation_plan: [
      {
        hours: 'Hours 0–3',
        milestone: 'Unified Workspace & Check-In API',
        deliverable: 'Port src/tokens.ts into Express backend with in-memory/SQLite session store.',
      },
      {
        hours: 'Hours 3–6',
        milestone: 'Live Ingestion Bridge',
        deliverable: 'Replace CSV loader in AttendanceChart.tsx with /api/analytics/cohort fetch.',
      },
      {
        hours: 'Hours 6–9',
        milestone: 'At-Risk Detection & Projector QR View',
        deliverable: 'Add live rotating QR projector screen and automated absence alerts.',
      },
      {
        hours: 'Hours 9–12',
        milestone: 'Verification & Demo Polish',
        deliverable: 'End-to-end check-in simulation and mobile check-in responsiveness check.',
      },
    ],
    dependency_compatibility_notes:
      'Both repositories use TypeScript; align React 18 -> 19 and Express 4.19 in a single package.json so qrcode and Recharts share one build pipeline.',
  };

  return {
    ...core,
    remix_markdown: buildRemixMarkdown(repoA, repoB, core),
    analysis_source: 'DEMO_FIXTURE',
  };
}
