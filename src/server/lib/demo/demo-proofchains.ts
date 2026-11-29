import type { ProofchainResult } from '../../../types/proofchain.ts';
import { buildProofGraph, buildRevivalOpportunityPlan } from '../proofchain/evidence-graph.ts';

const DEMO_OWNER = 'thaw-showcase';

export function getDemoProofchain(fullName: string): ProofchainResult | null {
  if (fullName === `${DEMO_OWNER}/podcast-feed-harvester`) {
    const blockerOrigin = {
      evidenceId: 'bo-harvester-ts-34',
      type: 'COMMENT_WORKAROUND' as const,
      file: 'src/harvester.ts',
      line: 34,
      commitSha: 'a4f8c12e9b71d3058a24c9e1b6f3d09a81e2c417',
      commitDate: '2023-11-18T16:40:00Z',
      url: 'https://github.com/danmactough/node-feedparser/issues/314',
      quote: '// WORKAROUND: danmactough/node-feedparser#314 drops stream redirects on Node 18+',
      established: true,
      statusMessage: 'Documented blocker found in src/harvester.ts:34',
    };

    const upstreamLinkage = {
      upstreamRepo: 'danmactough/node-feedparser',
      upstreamUrl: 'https://github.com/danmactough/node-feedparser',
      issueNumber: 314,
      prNumber: 316,
      packageName: 'feedparser',
      ecosystem: 'npm' as const,
      apiSymbol: 'ReadableStream',
      historicalVersion: '2.2.9',
      workaroundDescription: 'Node 18 stream pipeline drops chunk events during 301 redirect traversal.',
    };

    const upstreamResolution = {
      verifiedVia: 'OFFLINE_PROOF_FIXTURE' as const,
      issueState: 'closed' as const,
      issueStateReason: 'completed' as const,
      prMerged: true,
      mergedAt: '2023-04-10T11:00:00Z',
      mergedCommitSha: '3d81b9a2c4e6f80a1b3d5e7f9a2b4c6e80d2f4a6',
      releaseTag: 'v2.2.10',
      releaseDate: '2023-04-18T09:00:00Z',
      isPreRelease: false,
      resolutionType: 'MERGED_FIX' as const,
      upstreamNotes: 'PR #316 merged WHATWG web streams compatibility. Released in feedparser v2.2.10.',
    };

    const apiSurfaceDifferential = {
      packageName: 'feedparser',
      historicalVersion: '2.2.9',
      targetVersion: '2.2.10',
      apiSymbol: 'ReadableStream',
      historicalStatus: 'DEPRECATED' as const,
      modernStatus: 'NATIVE_SUPPORT' as const,
      historicalDeclaration: '// Legacy event-emitter stream lacking web-stream pipeline support',
      modernDeclaration: 'export class FeedParser extends Transform implements NodeJS.ReadWriteStream { ... }',
      differentialSummary: 'v2.2.10 supports native Node.js 18+ web streams without dropping HTTP redirects.',
      proofType: 'DECLARATION_DIFF' as const,
    };

    const confidence = {
      level: 'CONFIRMED' as const,
      verdict: 'THAW' as const,
      score: 95,
      deterministicRule: 'RULE_PROOFCHAIN_COMPLETE_CONFIRMED',
      explanation: 'Complete deterministic Proofchain established: Documented blocker in src/harvester.ts:34 resolved by upstream PR #316 in danmactough/node-feedparser, published in v2.2.10, and validated with native stream compatibility.',
      caveats: ['All evidence links verified against authoritative repository and package declarations.'],
    };

    const revivalOpportunity = buildRevivalOpportunityPlan({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
    });

    const graph = buildProofGraph({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
    });

    return {
      id: 'pc-demo-podcast-feed-harvester',
      repoFullName: fullName,
      analyzedAt: new Date().toISOString(),
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
      graph,
    };
  }

  if (fullName === `${DEMO_OWNER}/campus-qr-checkin`) {
    const blockerOrigin = {
      evidenceId: 'bo-server-ts-42',
      type: 'COMMENT_WORKAROUND' as const,
      file: 'src/server.ts',
      line: 42,
      commitSha: '7c21b9e0d3a5f64e219b8c74a0e1d5f3210a8b4e',
      commitDate: '2024-06-22T14:12:00Z',
      url: 'https://github.com/expressjs/express/pull/5120',
      quote: '// WORKAROUND: unhandled promise rejections in Express v4 router requires express-async-errors',
      established: true,
      statusMessage: 'Documented blocker found in src/server.ts:42',
    };

    const upstreamLinkage = {
      upstreamRepo: 'expressjs/express',
      upstreamUrl: 'https://github.com/expressjs/express',
      issueNumber: null,
      prNumber: 5120,
      packageName: 'express',
      ecosystem: 'npm' as const,
      apiSymbol: 'router.route.all',
      historicalVersion: '4.19.2',
      workaroundDescription: 'Async handler errors drop silently unless wrapped in try/catch or monkey-patched.',
    };

    const upstreamResolution = {
      verifiedVia: 'OFFLINE_PROOF_FIXTURE' as const,
      issueState: 'closed' as const,
      issueStateReason: 'completed' as const,
      prMerged: true,
      mergedAt: '2024-09-10T14:20:00Z',
      mergedCommitSha: '9b2a7e18c4d29f0e1a3b5c7d8e9f0a1b2c3d4e5f',
      releaseTag: 'v5.0.0',
      releaseDate: '2024-09-15T16:00:00Z',
      isPreRelease: false,
      resolutionType: 'MERGED_FIX' as const,
      upstreamNotes: 'Express v5 native async route rejection forwarding to next(err).',
    };

    const apiSurfaceDifferential = {
      packageName: 'express',
      historicalVersion: '4.19.2',
      targetVersion: '5.0.0',
      apiSymbol: 'router.route.all',
      historicalStatus: 'BUGGY_SIGNATURE' as const,
      modernStatus: 'PRESENT' as const,
      historicalDeclaration: 'all(...handlers: RequestHandler[]): this; // Synchronous rejections unhandled',
      modernDeclaration: 'all(...handlers: (RequestHandler | AsyncRequestHandler)[]): this; // Native promise rejection handling',
      differentialSummary: 'Express v5 natively catches and forwards rejected async route handler promises.',
      proofType: 'DECLARATION_DIFF' as const,
    };

    const confidence = {
      level: 'CONFIRMED' as const,
      verdict: 'THAW' as const,
      score: 94,
      deterministicRule: 'RULE_PROOFCHAIN_COMPLETE_CONFIRMED',
      explanation: 'Complete deterministic Proofchain established: Express v4 unhandled async rejection blocker in src/server.ts resolved natively by Express v5.0.0 release.',
      caveats: ['Requires updating Express dependency to ^5.0.0 and removing redundant error wrapping.'],
    };

    const revivalOpportunity = buildRevivalOpportunityPlan({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
    });

    const graph = buildProofGraph({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
    });

    return {
      id: 'pc-demo-campus-qr-checkin',
      repoFullName: fullName,
      analyzedAt: new Date().toISOString(),
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
      graph,
    };
  }

  if (fullName === `${DEMO_OWNER}/cohort-pulse-analytics`) {
    const blockerOrigin = {
      evidenceId: 'bo-chartgrid-tsx-88',
      type: 'COMMENT_WORKAROUND' as const,
      file: 'src/components/ChartGrid.tsx',
      line: 88,
      commitSha: '5e98a11c4b23f770a19d4e8c331b0a7e92c4d118',
      commitDate: '2024-07-11T19:05:00Z',
      url: 'https://github.com/recharts/recharts/issues/3890',
      quote: '// HACK: Recharts v2 ResizeObserver race condition in flex layout recharts#3890',
      established: true,
      statusMessage: 'Documented blocker found in src/components/ChartGrid.tsx:88',
    };

    const upstreamLinkage = {
      upstreamRepo: 'recharts/recharts',
      upstreamUrl: 'https://github.com/recharts/recharts',
      issueNumber: 3890,
      prNumber: 3912,
      packageName: 'recharts',
      ecosystem: 'npm' as const,
      apiSymbol: 'ResponsiveContainer',
      historicalVersion: '2.8.0',
      workaroundDescription: 'ResizeObserver loop limit exceeded error when charts re-render inside grid.',
    };

    const upstreamResolution = {
      verifiedVia: 'OFFLINE_PROOF_FIXTURE' as const,
      issueState: 'closed' as const,
      issueStateReason: 'completed' as const,
      prMerged: true,
      mergedAt: '2024-05-18T10:00:00Z',
      mergedCommitSha: '2f81a7b9c3e5d0f1a2b4c6e80d2f4a6e8b1c3d5',
      releaseTag: 'v2.12.7',
      releaseDate: '2024-05-22T14:30:00Z',
      isPreRelease: false,
      resolutionType: 'MERGED_FIX' as const,
      upstreamNotes: 'PR #3912 decoupled ResizeObserver callbacks using requestAnimationFrame throttle in v2.12.7.',
    };

    const apiSurfaceDifferential = {
      packageName: 'recharts',
      historicalVersion: '2.8.0',
      targetVersion: '2.12.7',
      apiSymbol: 'ResponsiveContainer',
      historicalStatus: 'BUGGY_SIGNATURE' as const,
      modernStatus: 'PRESENT' as const,
      historicalDeclaration: 'export class ResponsiveContainer extends Component<ResponsiveContainerProps> { ... }',
      modernDeclaration: 'export const ResponsiveContainer: React.FC<ResponsiveContainerProps>; // Throttled ResizeObserver',
      differentialSummary: 'v2.12.7 eliminates ResizeObserver notification loops in CSS grid and flex containers.',
      proofType: 'DECLARATION_DIFF' as const,
    };

    const confidence = {
      level: 'CONFIRMED' as const,
      verdict: 'THAW' as const,
      score: 92,
      deterministicRule: 'RULE_PROOFCHAIN_COMPLETE_CONFIRMED',
      explanation: 'Complete deterministic Proofchain established: Recharts container layout race condition resolved in v2.12.7.',
      caveats: ['Recharts upgrade to v2.12.7 fixes layout thrashing without manual debounce hooks.'],
    };

    const revivalOpportunity = buildRevivalOpportunityPlan({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
    });

    const graph = buildProofGraph({
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDiff: apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
    });

    return {
      id: 'pc-demo-cohort-pulse-analytics',
      repoFullName: fullName,
      analyzedAt: new Date().toISOString(),
      blockerOrigin,
      upstreamLinkage,
      upstreamResolution,
      apiSurfaceDifferential,
      confidence,
      revivalOpportunity,
      graph,
    };
  }

  return null;
}
