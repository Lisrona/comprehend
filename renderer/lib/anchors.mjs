/**
 * Anchors: the mechanism that lets a page report when it has gone stale.
 *
 * A generated page's defining failure is not being wrong on day one — it is
 * rotting invisibly by month six while still being read as current. So every
 * substantive claim carries a `path:line` reference, and those references are
 * recorded in a manifest beside the page. Verification re-resolves them later.
 *
 * Two design commitments, both learned the hard way:
 *
 * 1. **The manifest is a sidecar, not the prose.** Anchors are extracted once at
 *    generation time and stored. Re-parsing rendered prose to find them is lossy
 *    the moment a reference appears inside a table cell or an escaped span.
 * 2. **A line number alone is not an anchor.** Code moves. Each anchor carries a
 *    fingerprint of the line it pointed at, so an edit *at* that line is
 *    detectable, not merely a file that vanished.
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Anchors are written as inline code — `renderer/lib/markdown.mjs:148` — because
 * a bare `word:123` in prose is far too easy to match by accident.
 */
const ANCHOR_PATTERN = /`([A-Za-z0-9._][A-Za-z0-9._/-]*\.[A-Za-z][A-Za-z0-9]{0,7}):(\d+)`/g;

/**
 * Split a file into lines, dropping the empty element a trailing newline
 * produces. Without this a one-line file looks two lines long, and an anchor
 * pointing past the end reports as a changed line instead of an out-of-range one.
 */
function splitLines(text) {
  const lines = text.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Short, stable fingerprint of a line's meaningful content. */
export function fingerprint(line) {
  return createHash('sha256').update(line.trim()).digest('hex').slice(0, 12);
}

/**
 * Find every anchor in a markdown document.
 *
 * @param {string} markdown
 * @returns {Array<{path: string, line: number, context: string}>}
 */
export function extractAnchors(markdown) {
  const text = String(markdown).replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const found = [];
  const seen = new Set();

  for (const [index, sourceLine] of lines.entries()) {
    for (const match of sourceLine.matchAll(ANCHOR_PATTERN)) {
      const key = `${match[1]}:${match[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({
        path: match[1],
        line: Number(match[2]),
        // Enough surrounding prose to name the claim in a staleness report.
        context: sourceLine.trim().slice(0, 120),
        documentLine: index + 1,
      });
    }
  }
  return found;
}

/**
 * Build a manifest for a set of documents.
 *
 * @param {Array<{path: string, markdown: string}>} documents page-relative path + source
 * @param {string} repoRoot repository the anchors point into
 * @returns {Promise<object>} manifest, ready to serialise
 */
export async function buildManifest(documents, repoRoot) {
  const anchors = [];
  // Several claims commonly cite one file, so read each target once.
  const cache = new Map();

  const linesOf = async (path) => {
    if (!cache.has(path)) {
      try {
        cache.set(path, splitLines(await readFile(join(repoRoot, path), 'utf8')));
      } catch {
        cache.set(path, null);
      }
    }
    return cache.get(path);
  };

  for (const doc of documents) {
    for (const anchor of extractAnchors(doc.markdown)) {
      // Fingerprint the line as it is now, so a later edit is detectable. A null
      // fingerprint means unresolvable at generation time, which verification
      // reports rather than treating as fine.
      const lines = await linesOf(anchor.path);
      const line = lines?.[anchor.line - 1];
      anchors.push({
        document: doc.path,
        ...anchor,
        fingerprint: line === undefined ? null : fingerprint(line),
      });
    }
  }

  return { version: 1, repoRoot: '.', anchors };
}

/**
 * Re-resolve a manifest against a repository.
 *
 * Three staleness classes, which are the whole contract: the file is gone, the
 * line is past the end of the file, or the line's content changed.
 *
 * @returns {Promise<{checked: number, stale: Array<{reason: string, path: string, line: number, document: string, context: string}>}>}
 */
export async function resolveManifest(manifest, repoRoot) {
  const stale = [];
  const cache = new Map();

  for (const anchor of manifest.anchors ?? []) {
    let lines = cache.get(anchor.path);
    if (lines === undefined) {
      try {
        lines = splitLines(await readFile(join(repoRoot, anchor.path), 'utf8'));
      } catch {
        lines = null;
      }
      cache.set(anchor.path, lines);
    }

    if (lines === null) {
      stale.push({ ...anchor, reason: 'file is gone' });
      continue;
    }
    const line = lines[anchor.line - 1];
    if (line === undefined) {
      stale.push({ ...anchor, reason: `file has only ${lines.length} line${lines.length === 1 ? '' : 's'}` });
      continue;
    }
    if (anchor.fingerprint === null) {
      stale.push({ ...anchor, reason: 'anchor never resolved when the page was written' });
      continue;
    }
    if (fingerprint(line) !== anchor.fingerprint) {
      stale.push({ ...anchor, reason: 'the line changed' });
    }
  }

  return { checked: (manifest.anchors ?? []).length, stale };
}
