#!/usr/bin/env node
/**
 * comprehend-render — turn a markdown documentation set into a polished HTML site.
 *
 * Markdown stays canonical: it is the format that survives, diffs, and renders
 * on GitHub without a toolchain. HTML is the *reading* artefact — the same
 * content with navigation, real typography, resolved diagrams, and a print
 * stylesheet. This script is the bridge, and it deliberately has no
 * dependencies: a documentation pipeline that cannot run in a clean checkout
 * five years from now has failed at its one job.
 *
 * Usage:
 *   node renderer/comprehend-render.mjs <file.md|dir> [options]
 *
 * Options:
 *   --out <dir>          output directory (default: <input>/html, or ./html for a file)
 *   --title <text>       site title shown in the sidebar
 *   --subtitle <text>    small text under the site title
 *   --single-file        emit one self-contained index.html containing every document
 *   --external-assets    write styles.css/app.js instead of inlining them
 *   --mermaid <mode>     auto | mmdc | js | code   (default: auto)
 *   --no-network         never reference a CDN; implies mermaid falls back locally
 *   --trust-html         skip HTML/SVG sanitising (only for docs you author)
 *   --no-inline-svg      keep `![](x.svg)` as an <img> instead of inlining the file
 *   --order <a,b,c>      explicit document order (paths relative to input dir)
 *   --font <sans|serif>  default body typeface (readers can toggle)
 *   --wide               drop the reading-measure cap on body text
 *   --footer <text>      footer line (markdown-free plain text)
 *   --quiet              only report errors
 */

import { readdir, readFile, mkdir, writeFile, stat, copyFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderMarkdown, createSlugger, escapeHtml, findWrappedParagraphs } from './lib/markdown.mjs';
import { sanitizeHtml, prepareInlineSvg } from './lib/sanitize.mjs';
import { createMermaidCollector, mermaidPlaceholderPattern, renderMermaidBlocks, resolveMermaidMode } from './lib/mermaid.mjs';
import { renderPage, THEME_CSS, THEME_JS } from './lib/page.mjs';
import { buildManifest } from './lib/anchors.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Docs a reader should meet in this order, whatever the filesystem thinks. */
const PREFERRED_ORDER = [
  'overview.md',
  'index.md',
  'readme.md',
  'architecture.md',
  'decisions.md',
  'backlog-and-drift.md',
  'operations.md',
  'glossary.md',
];

const SKIP_DIRS = new Set(['node_modules', 'html', '.git', '.claude', 'dist', 'build', 'vendor']);

function parseArgs(argv) {
  const options = {
    input: null,
    out: null,
    title: null,
    subtitle: null,
    singleFile: false,
    externalAssets: false,
    mermaid: 'auto',
    network: true,
    trustHtml: false,
    inlineSvg: true,
    order: null,
    font: 'sans',
    wide: false,
    footer: null,
    quiet: false,
    lintWrapping: false,
    anchors: null,
    repo: null,
  };

  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => argv[++i];
    switch (arg) {
      case '--out': options.out = next(); break;
      case '--title': options.title = next(); break;
      case '--subtitle': options.subtitle = next(); break;
      case '--single-file': options.singleFile = true; break;
      case '--external-assets': options.externalAssets = true; break;
      case '--mermaid': options.mermaid = (next() ?? 'auto').toLowerCase(); break;
      case '--no-network': options.network = false; break;
      case '--trust-html': options.trustHtml = true; break;
      case '--no-inline-svg': options.inlineSvg = false; break;
      case '--order': options.order = (next() ?? '').split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--font': options.font = (next() ?? 'sans').toLowerCase(); break;
      case '--wide': options.wide = true; break;
      case '--footer': options.footer = next(); break;
      case '--quiet': options.quiet = true; break;
      case '--lint-wrapping': options.lintWrapping = true; break;
      case '--anchors': options.anchors = next(); break;
      case '--repo': options.repo = next(); break;
      case '-h': case '--help': options.help = true; break;
      default:
        if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
        positional.push(arg);
    }
  }
  options.input = positional[0] ?? null;
  if (!['auto', 'mmdc', 'js', 'code'].includes(options.mermaid)) {
    throw new Error(`--mermaid expects auto|mmdc|js|code, got "${options.mermaid}"`);
  }
  return options;
}

async function collectMarkdown(root) {
  const found = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name.toLowerCase())) await walk(full);
      } else if (/\.(md|markdown)$/i.test(entry.name)) {
        found.push(full);
      }
    }
  };
  await walk(root);
  return found;
}

function orderDocuments(paths, root, explicitOrder) {
  const rank = (path) => {
    const rel = relative(root, path).split(sep).join('/').toLowerCase();
    if (explicitOrder) {
      const index = explicitOrder.findIndex((entry) => entry.toLowerCase().replace(/^\.\//, '') === rel);
      if (index !== -1) return [0, index, rel];
    }
    const preferred = PREFERRED_ORDER.indexOf(basename(rel));
    const depth = rel.includes('/') ? 1 : 0;
    return [1, depth * 1000 + (preferred === -1 ? 500 + rel.charCodeAt(0) : preferred), rel];
  };
  return [...paths].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2]);
  });
}

/**
 * Anchors point into the repository, not into the documentation directory —
 * docs almost always live inside the repo they describe. Walk up for a .git
 * directory and fall back to the working directory.
 */
function discoverRepoRoot(from) {
  let dir = resolve(from);
  for (let depth = 0; depth < 24; depth += 1) {
    if (existsSync(join(dir, '.git'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

const htmlNameFor = (relPath) => relPath.replace(/\.(md|markdown)$/i, '.html').split(sep).join('/');

/** Prettify a filename into a nav label when the document has no H1. */
const titleFromPath = (relPath) =>
  basename(relPath).replace(/\.(md|markdown)$/i, '').replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.input) {
    process.stdout.write(await readFile(join(HERE, 'README.md'), 'utf8').catch(() => 'Usage: comprehend-render <file.md|dir> [--out dir]\n'));
    process.exit(options.input ? 0 : 1);
  }

  const inputPath = resolve(options.input);
  if (!existsSync(inputPath)) throw new Error(`Input not found: ${inputPath}`);
  const inputStat = await stat(inputPath);
  const root = inputStat.isDirectory() ? inputPath : dirname(inputPath);
  const outDir = resolve(options.out ?? join(root, 'html'));
  const log = (message) => { if (!options.quiet) process.stdout.write(`${message}\n`); };

  const sources = inputStat.isDirectory() ? await collectMarkdown(inputPath) : [inputPath];
  if (!sources.length) throw new Error(`No markdown files found under ${inputPath}`);
  const ordered = orderDocuments(sources, root, options.order);

  const mermaidResolved = await resolveMermaidMode({
    mode: options.mermaid,
    network: options.network,
    vendorFile: join(HERE, 'vendor', 'mermaid.min.js'),
    projectRoot: process.cwd(),
  });

  const sanitize = options.trustHtml ? (html) => html : sanitizeHtml;
  const assets = new Map(); // absolute source path -> output relative path
  const warnings = [];

  // ---- pass 1: render each document to a fragment ------------------------
  const documents = [];
  for (const source of ordered) {
    const relPath = relative(root, source).split(sep).join('/');
    const markdown = await readFile(source, 'utf8');
    const collector = createMermaidCollector();
    const docDir = dirname(source);

    if (options.lintWrapping) {
      // Hard-wrapped prose renders correctly and reads badly at source, so the
      // only place it can be caught is here.
      for (const hit of findWrappedParagraphs(markdown)) {
        warnings.push(`${relPath}:${hit.line}: paragraph looks hard-wrapped — "${hit.text}…"`);
      }
    }

    const resolveLink = (href) => {
      if (/^([a-z]+:|#|\/\/)/i.test(href)) return href;
      const [target, hash = ''] = href.split('#');
      if (!target) return href;
      if (!/\.(md|markdown)$/i.test(target)) return href;
      const absolute = resolve(docDir, target);
      const known = ordered.some((candidate) => candidate === absolute);
      if (!known) return href;
      const targetRel = htmlNameFor(relative(root, absolute).split(sep).join('/'));
      const fromDir = dirname(relPath) === '.' ? '' : dirname(relPath);
      const rebased = fromDir ? relative(fromDir, targetRel).split(sep).join('/') : targetRel;
      return options.singleFile ? `#doc-${slugForDoc(relative(root, absolute))}${hash ? `-${hash}` : ''}` : `${rebased}${hash ? `#${hash}` : ''}`;
    };

    const renderImage = ({ alt, href, title }) => {
      const isLocal = !/^([a-z]+:|\/\/|data:)/i.test(href);
      if (isLocal) {
        const absolute = resolve(docDir, href.split('#')[0]);
        if (existsSync(absolute)) {
          // An SVG inlined into the page inherits `currentColor` and text
          // metrics, so a diagram exported from a drawing tool still tracks the
          // reader's theme instead of sitting in a white box.
          if (options.inlineSvg && extname(absolute).toLowerCase() === '.svg') {
            const svg = prepareInlineSvg(readFileSyncCached(absolute), { sanitize: !options.trustHtml });
            const label = alt ? ` role="img" aria-label="${escapeHtml(alt)}"` : ' aria-hidden="true"';
            const tagged = svg.replace(/<svg\b/i, (m) => `${m}${label}`);
            return `<figure class="doc-figure">${tagged}${title || alt ? `<figcaption>${escapeHtml(title || alt)}</figcaption>` : ''}</figure>`;
          }
          const assetRel = registerAsset(assets, absolute, root);
          const fromDir = dirname(relPath) === '.' ? '' : dirname(relPath);
          const src = fromDir ? relative(fromDir, assetRel).split(sep).join('/') : assetRel;
          return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy" />`;
        }
        warnings.push(`${relPath}: image not found — ${href}`);
      }
      return `<img src="${escapeHtml(href)}" alt="${escapeHtml(alt)}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy" />`;
    };

    const rendered = renderMarkdown(markdown, {
      slugger: createSlugger(),
      sanitize,
      resolveLink,
      renderImage,
      renderMermaid: collector.render,
    });

    documents.push({
      source,
      relPath,
      htmlPath: htmlNameFor(relPath),
      title: rendered.title ?? titleFromPath(relPath),
      description: rendered.meta.description ?? '',
      group: rendered.meta.group ?? (relPath.includes('/') ? dirname(relPath) : ''),
      headings: rendered.headings,
      fragment: rendered.html,
      mermaidBlocks: collector.blocks,
      meta: rendered.meta,
      words: markdown.replace(/^---[\s\S]*?---/, '').split(/\s+/).filter(Boolean).length,
      // Retained only when a manifest is being written; pages can be large.
      markdown: options.anchors ? markdown : null,
    });
  }

  // ---- pass 2: resolve diagrams (async, so it happens after parsing) -----
  const allBlocks = documents.flatMap((doc) => doc.mermaidBlocks);
  const mermaidResult = await renderMermaidBlocks(allBlocks, mermaidResolved);
  warnings.push(...mermaidResult.warnings);

  let cursor = 0;
  for (const doc of documents) {
    const count = doc.mermaidBlocks.length;
    const slice = mermaidResult.htmls.slice(cursor, cursor + count);
    cursor += count;
    doc.fragment = doc.fragment.replace(mermaidPlaceholderPattern, (_, index) => slice[Number(index)] ?? '');
    doc.diagramCount = count;
  }

  // ---- pass 3: write output ---------------------------------------------
  await mkdir(outDir, { recursive: true });

  // A null brand is legitimate: the sidebar simply carries the first document's
  // own title rather than a name the tool made up.
  const brand = options.title ?? deriveBrand(documents, root) ?? documents[0]?.title ?? '';
  const subtitle = options.subtitle ?? '';
  const footer = options.footer
    ? escapeHtml(options.footer)
    : `Rendered from markdown by <code>comprehend-render</code>. The markdown under <code>${escapeHtml(relative(process.cwd(), root) || '.')}</code> stays canonical.`;

  const navEntries = documents.map((doc) => ({
    href: options.singleFile ? `#doc-${slugForDoc(doc.relPath)}` : doc.htmlPath,
    title: doc.title,
    group: doc.group,
    headings: doc.headings,
  }));

  let assetHref = null;
  let scriptHref = null;
  if (options.externalAssets) {
    await writeFile(join(outDir, 'styles.css'), THEME_CSS, 'utf8');
    await writeFile(join(outDir, 'app.js'), THEME_JS, 'utf8');
    assetHref = 'styles.css';
    scriptHref = 'app.js';
  }

  const written = [];

  if (options.singleFile) {
    const content = documents
      .map((doc) => {
        const id = `doc-${slugForDoc(doc.relPath)}`;
        return `<section class="doc-section" id="${id}">\n${doc.fragment}\n</section>`;
      })
      .join('\n');
    const headings = documents.flatMap((doc) => [
      { depth: 2, id: `doc-${slugForDoc(doc.relPath)}`, text: doc.title },
      ...doc.headings.filter((h) => h.depth === 2).map((h) => ({ ...h, depth: 3 })),
    ]);
    const page = renderPage({
      title: brand,
      description: documents[0]?.description ?? '',
      content,
      headings,
      navEntries,
      current: navEntries[0]?.href ?? '',
      brand,
      brandSub: subtitle,
      footer,
      assetHref,
      scriptHref,
      bodyScripts: mermaidResult.bodyScript,
      wide: options.wide,
    });
    await writeFile(join(outDir, 'index.html'), applyFontDefault(page, options.font), 'utf8');
    written.push('index.html');
  } else {
    for (const [index, doc] of documents.entries()) {
      const fromDir = dirname(doc.htmlPath) === '.' ? '' : dirname(doc.htmlPath);
      const rebase = (href) => (fromDir && !href.startsWith('#') ? relative(fromDir, href).split(sep).join('/') : href);
      const page = renderPage({
        title: doc.title === brand ? brand : `${doc.title} · ${brand}`,
        description: doc.description,
        content: doc.fragment,
        headings: doc.headings,
        navEntries: navEntries.map((entry) => ({ ...entry, href: rebase(entry.href) })),
        current: rebase(doc.htmlPath),
        brand,
        brandSub: subtitle,
        crumbs: fromDir ? `${escapeHtml(fromDir)} / ${escapeHtml(basename(doc.relPath))}` : escapeHtml(doc.relPath),
        prev: index > 0 ? { href: rebase(documents[index - 1].htmlPath), title: documents[index - 1].title } : null,
        next: index < documents.length - 1 ? { href: rebase(documents[index + 1].htmlPath), title: documents[index + 1].title } : null,
        footer,
        assetHref: assetHref ? rebase(assetHref) : null,
        scriptHref: scriptHref ? rebase(scriptHref) : null,
        bodyScripts: doc.diagramCount ? mermaidResult.bodyScript : '',
        wide: options.wide,
      });
      const target = join(outDir, doc.htmlPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, applyFontDefault(page, options.font), 'utf8');
      written.push(doc.htmlPath);
    }

    // An entry point, so opening the directory lands on the intended first read.
    if (!written.includes('index.html') && documents.length) {
      const first = documents[0].htmlPath;
      await writeFile(
        join(outDir, 'index.html'),
        `<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8" />` +
          `<title>${escapeHtml(brand)}</title>` +
          `<meta http-equiv="refresh" content="0; url=${escapeHtml(first)}" />` +
          `</head><body><p>Redirecting to <a href="${escapeHtml(first)}">${escapeHtml(first)}</a>.</p></body></html>\n`,
        'utf8',
      );
      written.push('index.html');
    }
  }

  if (options.anchors) {
    // The manifest is what makes the page checkable later; see lib/anchors.mjs.
    const repoRoot = resolve(options.repo ?? discoverRepoRoot(root));
    const manifest = await buildManifest(documents.map((d) => ({ path: d.relPath, markdown: d.markdown })), repoRoot);
    manifest.repoRoot = relative(dirname(resolve(options.anchors)), repoRoot) || '.';
    const unresolved = manifest.anchors.filter((a) => a.fingerprint === null).length;
    const manifestPath = resolve(options.anchors);
    await mkdir(dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    log(`  anchors: ${manifest.anchors.length} recorded${unresolved ? `, ${unresolved} unresolved against ${relative(process.cwd(), repoRoot) || '.'}` : ''}`);
    for (const a of manifest.anchors.filter((x) => x.fingerprint === null)) {
      warnings.push(`${a.document}: anchor does not resolve — ${a.path}:${a.line}`);
    }
  }

  for (const [absolute, assetRel] of assets) {
    const target = join(outDir, assetRel);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(absolute, target);
  }

  // ---- report -----------------------------------------------------------
  const diagrams = documents.reduce((sum, doc) => sum + (doc.diagramCount ?? 0), 0);
  log(`comprehend-render → ${relative(process.cwd(), outDir) || outDir}`);
  log(`  ${documents.length} document${documents.length === 1 ? '' : 's'}, ${written.length} page${written.length === 1 ? '' : 's'}` +
      `${assets.size ? `, ${assets.size} asset${assets.size === 1 ? '' : 's'}` : ''}`);
  log(`  diagrams: ${diagrams} (${describeMermaidMode(mermaidResult.mode)})`);
  // The word count is reported, never enforced: truncation would cut mid-argument.
  const words = documents.reduce((sum, doc) => sum + (doc.words ?? 0), 0);
  log(`  words: ${words.toLocaleString('en-GB')}`);
  log(`  assets: ${options.externalAssets ? 'external styles.css/app.js' : 'inlined'}${options.singleFile ? ', single-file bundle' : ''}`);
  for (const warning of dedupe(warnings)) process.stderr.write(`  ! ${warning}\n`);
  log(`  open: ${join(relative(process.cwd(), outDir) || '.', 'index.html')}`);
}

const describeMermaidMode = (mode) =>
  mode === 'mmdc'
    ? 'static SVG, self-contained, theme-aware'
    : mode === 'js'
      ? 'rendered in the browser'
      : 'source blocks only';

const dedupe = (list) => [...new Set(list)];

const fileCache = new Map();
/** Synchronous by necessity: called from inside the synchronous markdown pass. */
function readFileSyncCached(path) {
  if (!fileCache.has(path)) fileCache.set(path, readFileSync(path, 'utf8'));
  return fileCache.get(path);
}

function registerAsset(assets, absolute, root) {
  if (assets.has(absolute)) return assets.get(absolute);
  const within = relative(root, absolute);
  const safe = within.startsWith('..')
    ? join('assets', basename(absolute))
    : within.split(sep).join('/');
  let candidate = safe;
  let counter = 1;
  const taken = new Set(assets.values());
  while (taken.has(candidate)) {
    const ext = extname(safe);
    candidate = `${safe.slice(0, -ext.length)}-${counter++}${ext}`;
  }
  assets.set(absolute, candidate);
  return candidate;
}

const slugForDoc = (relPath) =>
  relPath.replace(/\.(md|markdown)$/i, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase();

const applyFontDefault = (html, font) =>
  font === 'serif' ? html.replace('<body>', '<body data-font="serif">') : html;

/**
 * Derive the site's name from the repository, or return null.
 *
 * Nothing on a generated page may be a string the tool chose. The previous
 * implementation appended " docs" to a directory name and fell back to the word
 * "Documentation" — both inventions, and the kind that read as real because they
 * sit where a real name would. Omitting a name is honest; inventing one is not.
 *
 * @returns {string|null} a derived name, or null when nothing is derivable
 */
function deriveBrand(documents, root) {
  const first = documents[0];
  if (first?.meta?.site) return first.meta.site;

  // A package manifest is the most authoritative name a repo offers.
  for (const manifest of ['package.json', 'deno.json', 'jsr.json']) {
    try {
      const parsed = JSON.parse(readFileSyncCached(join(root, manifest)));
      if (typeof parsed.name === 'string' && parsed.name.trim()) return parsed.name.trim();
    } catch {
      // absent or unparseable; try the next source
    }
  }

  // Otherwise the repository's own first heading, which the author wrote.
  for (const readme of ['README.md', 'readme.md']) {
    try {
      const heading = readFileSyncCached(join(root, readme)).match(/^#\s+(.+)$/m);
      if (heading) return heading[1].replace(/[—–-]\s.*$/, '').trim() || null;
    } catch {
      // absent; fall through
    }
  }

  return first?.title ?? null;
}

main().catch((error) => {
  process.stderr.write(`comprehend-render: ${error.message}\n`);
  process.exit(1);
});
