import JSZip from 'jszip';
import type { PatchGenerationResponse } from '../../../types/patch.ts';

export async function createRevivalZipBuffer(patchResponse: PatchGenerationResponse): Promise<Buffer> {
  const zip = new JSZip();

  zip.file('REVIVE.md', patchResponse.revive_markdown);
  zip.file('patch-metadata.json', JSON.stringify(patchResponse.metadata, null, 2));
  zip.file('dependency-audit.json', JSON.stringify(patchResponse.dependency_audit, null, 2));

  if (patchResponse.patch_available && patchResponse.combined_patch) {
    zip.file('revive.patch', patchResponse.combined_patch);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
