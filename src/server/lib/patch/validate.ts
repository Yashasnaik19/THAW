import { containsPotentialSecrets } from '../security/sanitize.ts';
import { validatePatchFilePath } from '../security/paths.ts';

export interface ValidateProposedChangeInput {
  path: string;
  operation: 'UPDATE' | 'ADD';
  proposedBaseBlobSha: string | null;
  actualBlobSha: string | null;
  originalContent: string;
  proposedContent: string;
  inspectedTreePaths?: Set<string>;
}

export interface ValidateProposedChangeResult {
  valid: boolean;
  normalizedPath: string;
  reason?: string;
}

function validateJsonFile(content: string, path: string): string | null {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (path.endsWith('package.json')) {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return 'package.json must be a valid JSON object.';
      }
    }
    return null;
  } catch (err) {
    return `Invalid JSON syntax in ${path}: ${err instanceof Error ? err.message : 'parse error'}`;
  }
}

function validateTomlBasic(content: string, path: string): string | null {
  const lines = content.split('\n');
  let openDoubleQuoteBlock = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const tripleQuotes = (trimmed.match(/"""/g) || []).length;
    if (tripleQuotes % 2 === 1) {
      openDoubleQuoteBlock = !openDoubleQuoteBlock;
    }
    if (!openDoubleQuoteBlock && trimmed.startsWith('[') && !trimmed.endsWith(']')) {
      return `Invalid TOML header at line ${i + 1} in ${path}.`;
    }
  }
  if (openDoubleQuoteBlock) {
    return `Unclosed multiline string in ${path}.`;
  }
  return null;
}

export function validateProposedFileChange(
  input: ValidateProposedChangeInput,
): ValidateProposedChangeResult {
  const pathCheck = validatePatchFilePath(
    input.path,
    input.operation,
    input.inspectedTreePaths,
  );
  if (!pathCheck.safe) {
    return {
      valid: false,
      normalizedPath: pathCheck.normalizedPath,
      reason: pathCheck.reason,
    };
  }

  if (input.operation === 'UPDATE') {
    if (!input.actualBlobSha) {
      return {
        valid: false,
        normalizedPath: pathCheck.normalizedPath,
        reason: `Original file "${pathCheck.normalizedPath}" could not be retrieved from repository.`,
      };
    }
    if (input.proposedBaseBlobSha && input.proposedBaseBlobSha !== input.actualBlobSha) {
      return {
        valid: false,
        normalizedPath: pathCheck.normalizedPath,
        reason: `Base blob SHA mismatch for "${pathCheck.normalizedPath}" (expected ${input.proposedBaseBlobSha.slice(0, 8)}, actual ${input.actualBlobSha.slice(0, 8)}).`,
      };
    }
  }

  if (!input.proposedContent || input.proposedContent.trim().length === 0) {
    return {
      valid: false,
      normalizedPath: pathCheck.normalizedPath,
      reason: 'Proposed file content is empty.',
    };
  }

  if (input.operation === 'UPDATE' && input.proposedContent === input.originalContent) {
    return {
      valid: false,
      normalizedPath: pathCheck.normalizedPath,
      reason: 'Proposed content is identical to original file.',
    };
  }

  if (containsPotentialSecrets(input.proposedContent)) {
    return {
      valid: false,
      normalizedPath: pathCheck.normalizedPath,
      reason: 'Proposed content appears to contain credential or secret material.',
    };
  }

  if (pathCheck.normalizedPath.toLowerCase().endsWith('.json')) {
    const jsonErr = validateJsonFile(input.proposedContent, pathCheck.normalizedPath);
    if (jsonErr) {
      return { valid: false, normalizedPath: pathCheck.normalizedPath, reason: jsonErr };
    }
  }

  if (pathCheck.normalizedPath.toLowerCase().endsWith('.toml')) {
    const tomlErr = validateTomlBasic(input.proposedContent, pathCheck.normalizedPath);
    if (tomlErr) {
      return { valid: false, normalizedPath: pathCheck.normalizedPath, reason: tomlErr };
    }
  }

  return {
    valid: true,
    normalizedPath: pathCheck.normalizedPath,
  };
}
