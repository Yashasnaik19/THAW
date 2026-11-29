import { Router } from 'express';
import { z } from 'zod';
import { GitHubApiError, githubFetchJson } from './lib/github/client.ts';
import { discoverColdRepositories } from './lib/github/repositories.ts';
import { fetchRecentCommits } from './lib/github/commits.ts';
import { fetchRepositoryTree } from './lib/github/tree.ts';
import {
  collectManifestsAndSnippets,
  fetchGitHubFileContent,
  fetchOpenIssueTitles,
  fetchReadmeExcerpt,
} from './lib/github/manifests.ts';
import { compressForensicPayload } from './lib/github/compression.ts';
import { inspectRepositoryDependencies } from './lib/registry/inspect.ts';
import {
  getDemoPatchSourceSnapshots,
  runDemoAnalysis,
  runDemoRemix,
  runDemoScan,
} from './lib/demo/demo-engine.ts';
import { assembleDeterministicPatch } from './lib/patch/generate.ts';
import type { OriginalFileSnapshot } from './lib/patch/generate.ts';
import { createRevivalZipBuffer } from './lib/patch/package.ts';
import { validateGitHubUsername, validateRepoFullName } from './lib/security/sanitize.ts';
import { validatePatchFilePath } from './lib/security/paths.ts';
import { THAW_ENGINE_VERSION, classifyRepositoryRuleBased } from '../lib/ml/taxonomy.ts';
import { buildDeterministicDiagnostic } from '../lib/forensic/scoring.ts';
import { buildDeterministicRemixConcept } from '../lib/forensic/remix.ts';
import { getAiProviderConfig, processRepositoryAnalysis, testCoarenaConnection } from './lib/ai/provider.ts';
import { buildProofchainResult } from './lib/proofchain/evidence-graph.ts';
import { getDemoProofchain } from './lib/demo/demo-proofchains.ts';
import type { CompressedForensicsPayload, RepositoryCardData } from '../types/repository.ts';
import type {
  AnalyzeResponse,
  RepositoryEvidenceBundle,
  ThawDiagnosticResult,
} from '../types/diagnostic.ts';

const ScanRequestSchema = z.object({
  username: z.string().max(100).optional(),
  startPage: z.number().int().min(1).max(20).optional(),
  maxPages: z.number().int().min(1).max(3).optional(),
  mode: z.enum(['LIVE', 'DEMO']).optional(),
});

const EvidenceRequestSchema = z.object({
  fullName: z.string().min(3).max(160),
  mode: z.enum(['LIVE', 'DEMO']).optional(),
  repository: z
    .object({
      description: z.string().nullable().optional(),
      language: z.string().nullable().optional(),
      default_branch: z.string().min(1).max(120).optional(),
      created_at: z.string().optional(),
      pushed_at: z.string().optional(),
      last_default_branch_commit_at: z.string().optional(),
      last_commit_sha: z.string().nullable().optional(),
      archived: z.boolean().optional(),
      stargazers_count: z.number().optional(),
      html_url: z.string().optional(),
    })
    .optional(),
});

const PatchRequestSchema = z.object({
  forensics: z.custom<CompressedForensicsPayload>((val) => Boolean(val && typeof val === 'object')),
  diagnostic: z.custom<ThawDiagnosticResult>((val) => Boolean(val && typeof val === 'object')),
  mode: z.enum(['LIVE', 'DEMO']).optional(),
  format: z.enum(['json', 'zip']).optional(),
});

const RemixRequestSchema = z.object({
  repoA: z.custom<CompressedForensicsPayload>((val) => Boolean(val && typeof val === 'object')),
  repoB: z.custom<CompressedForensicsPayload>((val) => Boolean(val && typeof val === 'object')),
  mode: z.enum(['LIVE', 'DEMO']).optional(),
});

async function collectLiveEvidenceBundle(params: {
  owner: string;
  repo: string;
  repository?: z.infer<typeof EvidenceRequestSchema>['repository'];
}): Promise<RepositoryEvidenceBundle> {
  const { owner, repo, repository } = params;
  const defaultBranch = repository?.default_branch || 'main';
  const analysisDate = new Date().toISOString();

  const [commitsRes, treeRes, readmeRes, issuesRes] = await Promise.all([
    fetchRecentCommits(owner, repo, defaultBranch),
    fetchRepositoryTree(owner, repo, defaultBranch),
    fetchReadmeExcerpt(owner, repo, defaultBranch),
    fetchOpenIssueTitles(owner, repo),
  ]);

  const manifestsRes = await collectManifestsAndSnippets(
    owner,
    repo,
    defaultBranch,
    treeRes,
  );

  const latestCommit = commitsRes.commits[0];
  const baseCommitSha = repository?.last_commit_sha || latestCommit?.sha || null;
  const lastDefaultCommitAt =
    repository?.last_default_branch_commit_at ||
    latestCommit?.date ||
    repository?.pushed_at ||
    analysisDate;

  const compressed = compressForensicPayload({
    repository: {
      full_name: `${owner}/${repo}`,
      owner,
      name: repo,
      description: repository?.description ?? null,
      language: repository?.language ?? null,
      default_branch: defaultBranch,
      created_at: repository?.created_at || analysisDate,
      pushed_at: repository?.pushed_at || lastDefaultCommitAt,
      last_default_branch_commit_at: lastDefaultCommitAt,
      base_commit_sha: baseCommitSha,
      archived: Boolean(repository?.archived),
      stargazers_count: repository?.stargazers_count ?? 0,
      html_url: repository?.html_url || `https://github.com/${owner}/${repo}`,
    },
    analysisReferenceDate: analysisDate,
    readme: readmeRes.content,
    recentCommits: commitsRes.commits,
    treeTotalEntries: treeRes.totalEntries,
    treeTruncated: treeRes.truncated,
    treePaths: treeRes.paths,
    blobShas: treeRes.blobShas,
    manifests: manifestsRes.manifests,
    dependencies: manifestsRes.dependencies,
    lockfilesDetected: manifestsRes.lockfilesDetected,
    sourceSnippets: manifestsRes.sourceSnippets,
    openIssuesTitles: issuesRes.titles,
  });

  const rateLimit =
    manifestsRes.rateLimit ||
    treeRes.rateLimit ||
    commitsRes.rateLimit ||
    readmeRes.rateLimit;

  const registry = await inspectRepositoryDependencies(compressed.dependencies, rateLimit);

  return {
    full_name: compressed.repository.full_name,
    mode: 'LIVE',
    collected_at: analysisDate,
    forensics: compressed,
    package_intelligence: registry.items,
    registry_citations: registry.citations,
    rate_limit: rateLimit,
  };
}

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const config = getAiProviderConfig();
    res.json({
      ok: true,
      zeroSecretMode: true,
      aiProvider: config.hasKey ? 'COARENA_CONNECTED' : 'COARENA_KEY_MISSING',
      model: config.model,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ai/status', (_req, res) => {
    const config = getAiProviderConfig();
    res.json({
      provider: config.provider,
      model: config.model,
      hasKey: config.hasKey,
      keyMasked: config.keyMasked,
      timestamp: new Date().toISOString(),
    });
  });

  router.post('/ai/test', async (_req, res) => {
    const testResult = await testCoarenaConnection();
    res.json(testResult);
  });

  router.get('/github/rate-limit', async (_req, res) => {
    try {
      const { data, rateLimit } = await githubFetchJson<any>('/rate_limit');
      const core = data?.resources?.core || data?.rate || {};
      const authenticated = Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim());
      res.json({
        authenticated,
        limit: core.limit || rateLimit?.limit || (authenticated ? 5000 : 60),
        remaining: core.remaining ?? rateLimit?.remaining ?? (authenticated ? 4999 : 59),
        used: core.used ?? (core.limit ? core.limit - core.remaining : 1),
        reset: core.reset || 0,
        resource: 'core',
      });
    } catch (err) {
      const authenticated = Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim());
      res.status(500).json({
        authenticated,
        limit: authenticated ? 5000 : 60,
        remaining: 0,
        used: 0,
        reset: 0,
        error: err instanceof Error ? err.message : 'Failed to fetch GitHub rate limit.',
      });
    }
  });

  router.post('/scan', async (req, res) => {
    const parsed = ScanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scan request payload.' });
      return;
    }

    if (parsed.data.mode === 'DEMO') {
      res.json(runDemoScan());
      return;
    }

    const handleCheck = validateGitHubUsername(parsed.data.username ?? '');
    if (!handleCheck.valid) {
      res.status(400).json({ error: handleCheck.error || 'Invalid GitHub username.' });
      return;
    }

    try {
      const scanResult = await discoverColdRepositories(handleCheck.normalized, {
        startPage: parsed.data.startPage ?? 1,
        maxPages: parsed.data.maxPages ?? 3,
      });
      res.json(scanResult);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.status === 404 ? 404 : err.isRateLimit ? 429 : 502).json({
          error: err.message,
          rate_limit: err.rateLimit,
          is_rate_limit: err.isRateLimit,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unexpected error scanning GitHub profile.',
      });
    }
  });

  router.post('/evidence', async (req, res) => {
    const parsed = EvidenceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid repository evidence request.' });
      return;
    }

    const { fullName, mode, repository } = parsed.data;

    if (mode === 'DEMO' || fullName.startsWith('thaw-showcase/')) {
      const demo = runDemoAnalysis(fullName);
      if (!demo) {
        res.status(404).json({ error: `Demo fixture "${fullName}" was not found.` });
        return;
      }
      const bundle: RepositoryEvidenceBundle = {
        full_name: demo.full_name,
        mode: 'DEMO',
        collected_at: demo.analyzed_at,
        forensics: demo.forensics,
        package_intelligence: demo.diagnostic.package_intelligence,
        registry_citations: demo.diagnostic.grounding_citations,
        rate_limit: null,
      };
      res.json(bundle);
      return;
    }

    const repoCheck = validateRepoFullName(fullName);
    if (!repoCheck.valid) {
      res.status(400).json({ error: 'Invalid repository identifier. Expected owner/repo.' });
      return;
    }

    try {
      const bundle = await collectLiveEvidenceBundle({
        owner: repoCheck.owner,
        repo: repoCheck.repo,
        repository,
      });
      res.json(bundle);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.isRateLimit ? 429 : err.status || 502).json({
          error: err.message,
          rate_limit: err.rateLimit,
          is_rate_limit: err.isRateLimit,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to collect repository forensics.',
      });
    }
  });

  router.post('/analyze', async (req, res) => {
    const parsed = EvidenceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid repository analysis request.' });
      return;
    }

    const { fullName, mode, repository } = parsed.data;

    if (mode === 'DEMO' || fullName.startsWith('thaw-showcase/')) {
      const demo = runDemoAnalysis(fullName);
      if (!demo) {
        res.status(404).json({ error: `Demo fixture "${fullName}" was not found.` });
        return;
      }
      res.json(demo);
      return;
    }

    const repoCheck = validateRepoFullName(fullName);
    if (!repoCheck.valid) {
      res.status(400).json({ error: 'Invalid repository identifier. Expected owner/repo.' });
      return;
    }

    try {
      const bundle = await collectLiveEvidenceBundle({
        owner: repoCheck.owner,
        repo: repoCheck.repo,
        repository,
      });

      const analysisResult = await processRepositoryAnalysis({
        fullName: bundle.full_name,
        mode: 'LIVE',
        forensics: bundle.forensics,
        packageIntelligence: bundle.package_intelligence,
      });

      res.json(analysisResult);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.isRateLimit ? 429 : err.status || 502).json({
          error: err.message,
          rate_limit: err.rateLimit,
          is_rate_limit: err.isRateLimit,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to analyze repository with AI.',
      });
    }
  });

  router.get('/proofchain/:owner/:repo', async (req, res) => {
    const { owner, repo } = req.params;
    const fullName = `${owner}/${repo}`;

    if (fullName.startsWith('thaw-showcase/')) {
      const demoProofchain = getDemoProofchain(fullName);
      if (demoProofchain) {
        res.json(demoProofchain);
        return;
      }
    }

    try {
      const bundle = await collectLiveEvidenceBundle({
        owner,
        repo,
      });

      const proofchain = await buildProofchainResult({
        repoFullName: bundle.full_name,
        forensics: bundle.forensics,
        packageIntelligence: bundle.package_intelligence,
      });

      res.json(proofchain);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.isRateLimit ? 429 : err.status || 502).json({
          error: err.message,
          rate_limit: err.rateLimit,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate proofchain.',
      });
    }
  });


  router.post('/patch', async (req, res) => {
    const parsed = PatchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid patch generation request.' });
      return;
    }

    const { forensics, diagnostic, mode, format } = parsed.data;
    const repoInfo = forensics.repository;
    const isDemo = mode === 'DEMO' || repoInfo.full_name.startsWith('thaw-showcase/');

    const inspectedTreePaths = new Set(forensics.tree_summary.paths);
    for (const p of Object.keys(forensics.tree_summary.blob_shas)) {
      inspectedTreePaths.add(p);
    }

    let originalFiles = new Map<string, OriginalFileSnapshot>();

    try {
      if (isDemo) {
        originalFiles = getDemoPatchSourceSnapshots(repoInfo.full_name) ?? new Map();
      } else {
        const repoCheck = validateRepoFullName(repoInfo.full_name);
        if (!repoCheck.valid) {
          res.status(400).json({ error: 'Invalid repository name for patch assembly.' });
          return;
        }
        const ref = repoInfo.base_commit_sha || repoInfo.default_branch;

        for (const proposal of diagnostic.blocker_vs_fix_diff) {
          if (proposal.operation !== 'UPDATE') {
            continue;
          }
          const safety = validatePatchFilePath(proposal.path, 'UPDATE', inspectedTreePaths);
          if (!safety.safe) {
            continue;
          }
          const file = await fetchGitHubFileContent(
            repoCheck.owner,
            repoCheck.repo,
            safety.normalizedPath,
            ref,
          );
          if (file) {
            originalFiles.set(safety.normalizedPath, {
              content: file.content,
              sha: file.sha,
            });
          }
        }
      }

      const patchResult = assembleDeterministicPatch({
        forensics,
        diagnostic,
        originalFiles,
        inspectedTreePaths,
      });

      if (format === 'zip') {
        const zipBuffer = await createRevivalZipBuffer(patchResult);
        const safeSlug = repoInfo.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="thaw-revival-${safeSlug}.zip"`,
        );
        res.send(zipBuffer);
        return;
      }

      res.json(patchResult);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.isRateLimit ? 429 : err.status || 502).json({
          error: err.message,
          rate_limit: err.rateLimit,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to assemble revival patch.',
      });
    }
  });

  router.post('/remix', async (req, res) => {
    const parsed = RemixRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select two analyzed repositories to remix.' });
      return;
    }

    const { repoA, repoB, mode } = parsed.data;
    const isDemo =
      mode === 'DEMO' ||
      (repoA.repository.full_name.startsWith('thaw-showcase/') &&
        repoB.repository.full_name.startsWith('thaw-showcase/'));

    if (isDemo) {
      res.json(runDemoRemix(repoA.repository.full_name, repoB.repository.full_name));
      return;
    }

    res.json(buildDeterministicRemixConcept(repoA, repoB));
  });

  return router;
}

export type { RepositoryCardData };
