import type { BlockerOriginEvidence, UpstreamLinkage } from '../../../types/proofchain.ts';
import type { PackageIntelligenceItem } from '../../../types/diagnostic.ts';

// Common upstream repository mappings for well-known packages
const KNOWN_UPSTREAM_REPOS: Record<string, string> = {
  zod: 'colinhacks/zod',
  express: 'expressjs/express',
  request: 'request/request',
  axios: 'axios/axios',
  react: 'facebook/react',
  'react-dom': 'facebook/react',
  lodash: 'lodash/lodash',
  typescript: 'microsoft/TypeScript',
  prisma: 'prisma/prisma',
  '@prisma/client': 'prisma/prisma',
  vite: 'vitejs/vite',
  next: 'vercel/next.js',
  fastify: 'fastify/fastify',
  feedparser: 'danmactough/node-feedparser',
  jsonwebtoken: 'auth0/node-jsonwebtoken',
  pydantic: 'pydantic/pydantic',
  fastapi: 'tiangolo/fastapi',
  tokio: 'tokio-rs/tokio',
};

// Common symbols associated with historical blockers
const KNOWN_BLOCKED_SYMBOLS: Record<string, string> = {
  zod: 'safeParseAsync',
  express: 'router.route.all',
  request: 'stream.pipeline',
  feedparser: 'ReadableStream',
  axios: 'AbortSignal',
  jsonwebtoken: 'jwt.verifyAsync',
};

export function resolveUpstreamLinkage(
  blockerOrigin: BlockerOriginEvidence,
  packageIntelligence: PackageIntelligenceItem[],
): UpstreamLinkage {
  let upstreamRepo: string | null = null;
  let issueNumber: number | null = null;
  let prNumber: number | null = null;
  let packageName = 'unknown-package';
  let ecosystem: 'npm' | 'pypi' | 'cargo' | 'generic' = 'npm';
  let apiSymbol: string | null = null;
  let historicalVersion = '0.0.0';
  let workaroundDescription = blockerOrigin.quote;

  // 1. If blockerOrigin has a GitHub URL
  if (blockerOrigin.url) {
    const urlMatch = blockerOrigin.url.match(/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/(issues|pull)\/(\d+)/i);
    if (urlMatch) {
      upstreamRepo = urlMatch[1];
      const type = urlMatch[2].toLowerCase();
      const num = parseInt(urlMatch[3], 10);
      if (type === 'pull') {
        prNumber = num;
      } else {
        issueNumber = num;
      }
    }
  }

  // 2. Extract issue/PR from quote if not in URL
  if (!issueNumber && !prNumber) {
    const quoteIssueMatch = blockerOrigin.quote.match(/(?:#|issue\s+|pr\s+)(\d+)/i);
    if (quoteIssueMatch) {
      const num = parseInt(quoteIssueMatch[1], 10);
      if (/pr\s+\d+/i.test(blockerOrigin.quote)) {
        prNumber = num;
      } else {
        issueNumber = num;
      }
    }
  }

  // 3. Match against package intelligence
  for (const pkg of packageIntelligence) {
    const nameLower = pkg.package_name.toLowerCase();
    const quoteLower = blockerOrigin.quote.toLowerCase();
    const fileLower = blockerOrigin.file.toLowerCase();

    if (quoteLower.includes(nameLower) || fileLower.includes(nameLower)) {
      packageName = pkg.package_name;
      ecosystem = pkg.ecosystem as any;
      historicalVersion = pkg.declared_version.replace(/[\^~>=<]/g, '').trim() || pkg.resolved_version || '1.0.0';
      if (!upstreamRepo) {
        if (KNOWN_UPSTREAM_REPOS[nameLower]) {
          upstreamRepo = KNOWN_UPSTREAM_REPOS[nameLower];
        } else if (pkg.repository_url) {
          const match = pkg.repository_url.match(/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/i);
          if (match) upstreamRepo = match[1];
        }
      }
      break;
    }
  }

  // If no package matched yet, check for first package with version drift or known repos
  if (packageName === 'unknown-package' && packageIntelligence.length > 0) {
    const firstDeprecatedOrDrifted = packageIntelligence.find(
      (p) => p.version_drift === 'DEPRECATED' || p.version_drift === 'MAJOR_BEHIND',
    ) || packageIntelligence[0];

    packageName = firstDeprecatedOrDrifted.package_name;
    ecosystem = firstDeprecatedOrDrifted.ecosystem as any;
    historicalVersion = firstDeprecatedOrDrifted.declared_version.replace(/[\^~>=<]/g, '').trim() || '1.0.0';
    if (!upstreamRepo) {
      if (KNOWN_UPSTREAM_REPOS[packageName.toLowerCase()]) {
        upstreamRepo = KNOWN_UPSTREAM_REPOS[packageName.toLowerCase()];
      } else if (firstDeprecatedOrDrifted.repository_url) {
        const match = firstDeprecatedOrDrifted.repository_url.match(/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/i);
        if (match) upstreamRepo = match[1];
      }
    }
  }

  // 4. Determine API symbol
  if (KNOWN_BLOCKED_SYMBOLS[packageName.toLowerCase()]) {
    apiSymbol = KNOWN_BLOCKED_SYMBOLS[packageName.toLowerCase()];
  } else {
    // Try to extract function/method name from quote: e.g. .stream(), safeParse(), etc.
    const symbolMatch = blockerOrigin.quote.match(/(?:function|method|property|symbol|call|polyfill\s+for|use)\s+([a-zA-Z0-9_$.]+)/i) ||
      blockerOrigin.quote.match(/([a-zA-Z0-9_$]+\.[a-zA-Z0-9_$]+)/);
    if (symbolMatch) {
      apiSymbol = symbolMatch[1];
    }
  }

  return {
    upstreamRepo,
    upstreamUrl: upstreamRepo ? `https://github.com/${upstreamRepo}` : null,
    issueNumber,
    prNumber,
    packageName,
    ecosystem,
    apiSymbol: apiSymbol || 'core-api',
    historicalVersion,
    workaroundDescription,
  };
}
