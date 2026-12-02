#!/usr/bin/env node
/**
 * comprehend-verify — ask a generated page whether it is still telling the truth.
 *
 * A page that cannot report its own drift is one you stop trusting after six
 * months, and by then you cannot tell which parts aged badly. This resolves every
 * anchor the page recorded and names the claims that no longer hold.
 *
 * It rewrites nothing. Deciding what a stale claim should now say needs judgement
 * about the code, which is the author's job; this tool's job is to find them.
 *
 * Usage:
 *   node renderer/comprehend-verify.mjs <manifest.json> [repo-root]
 *
 * The repo root defaults to the location the manifest recorded when it was built.
 *
 * Exits 0 when every anchor resolves, 1 when any is stale, 2 on a usage error —
 * so CI can gate on drift without parsing the output.
 */

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { resolveManifest } from './lib/anchors.mjs';

const USAGE = 'usage: comprehend-verify <manifest.json> [repo-root]\n';

async function main() {
  const [manifestPath, repoArg] = process.argv.slice(2);
  if (!manifestPath) {
    process.stderr.write(USAGE);
    process.exit(2);
  }

  let manifest;
  try {
    manifest = JSON.parse(await readFile(resolve(manifestPath), 'utf8'));
  } catch (error) {
    process.stderr.write(`comprehend-verify: cannot read manifest ${manifestPath} — ${error.message}\n`);
    process.exit(2);
  }

  // The manifest records where its repository sat relative to itself, so a
  // second argument is a convenience rather than a requirement.
  const repoRoot = repoArg
    ? resolve(repoArg)
    : resolve(dirname(resolve(manifestPath)), manifest.repoRoot ?? '.');
  const { checked, stale } = await resolveManifest(manifest, repoRoot);

  if (checked === 0) {
    process.stdout.write('comprehend-verify: the manifest records no anchors — nothing to check.\n');
    process.exit(0);
  }

  if (stale.length === 0) {
    process.stdout.write(`comprehend-verify: ${checked} anchor${checked === 1 ? '' : 's'} still ${checked === 1 ? 'resolves' : 'resolve'}. The page holds.\n`);
    process.exit(0);
  }

  process.stdout.write(`comprehend-verify: ${stale.length} of ${checked} anchors have gone stale.\n\n`);
  for (const claim of stale) {
    process.stdout.write(`  ${claim.path}:${claim.line} — ${claim.reason}\n`);
    if (claim.document) {
      const where = claim.documentLine ? `${claim.document}:${claim.documentLine}` : claim.document;
      process.stdout.write(`      claimed in ${where}\n`);
    }
    if (claim.context) process.stdout.write(`      "${claim.context}"\n`);
  }
  process.stdout.write('\nThese claims need re-checking against the code before the page is trusted again.\n');
  process.exit(1);
}

main().catch((error) => {
  process.stderr.write(`comprehend-verify: ${error.message}\n`);
  process.exit(2);
});
