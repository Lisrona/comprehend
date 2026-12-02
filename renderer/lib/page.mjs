/**
 * Document shell: navigation, table of contents, and the chrome that turns a
 * rendered fragment into a page someone can navigate, print, and share.
 *
 * The layout is a two-column reading environment: one outline on the left (the
 * documents in the set, and under the current one its own sections), and the
 * document beside it at a fixed measure. A reader who has lost the thread can
 * recover *where they are* and *what is coming* from that one column without
 * leaving the paragraph they are on.
 */

import { escapeHtml } from './markdown.mjs';
import { THEME_CSS, THEME_JS } from './theme.mjs';

/**
 * Sidebar entry: one document, with its outline nested under it.
 *
 * The outline is the page's only list of sections. It used to be printed twice,
 * once here and once in a right-hand column, and two lists of the same nine
 * headings compete for the reader's eye without telling them anything new. So
 * it lives here, numbered, and the scroll tracker in THEME_JS marks the section
 * in view. An entry gets an outline when its sections are on this page: the
 * current document, or every document in a single-file build (in-page hrefs).
 */
function navItem(entry, { current, includeHeadings, pageHeadings }) {
  const isCurrent = entry.href === current;
  const onThisPage = isCurrent || entry.href.startsWith('#');
  const source = entry.headings?.length ? entry.headings : isCurrent ? pageHeadings : [];
  const outline = (source ?? []).filter((h) => h.depth === 2 || h.depth === 3);
  const sub =
    includeHeadings && onThisPage && outline.length
      ? `<ol class="nav-sublist nav-outline">${outline
          .map((h) => `<li data-depth="${h.depth}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
          .join('')}</ol>`
      : '';
  return (
    `<li><a href="${escapeHtml(entry.href)}"${isCurrent ? ' aria-current="page"' : ''}>${escapeHtml(entry.title)}</a>${sub}</li>`
  );
}

function renderNav({ entries, current, brand, brandSub, pageHeadings = [], includeHeadings = true }) {
  if (!entries?.length) return '';
  const groups = new Map();
  for (const entry of entries) {
    const key = entry.group ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  const body = [...groups.entries()]
    .map(([group, items]) => {
      const label = group ? `<p class="nav-group-label">${escapeHtml(group)}</p>` : '';
      return `${label}<ul class="nav-list">${items.map((entry) => navItem(entry, { current, includeHeadings, pageHeadings })).join('')}</ul>`;
    })
    .join('');

  return `<nav class="sidebar" aria-label="Documentation">
  <a class="brand" href="${escapeHtml(entries[0].href)}">${escapeHtml(brand)}</a>
  ${brandSub ? `<p class="brand-sub">${escapeHtml(brandSub)}</p>` : ''}
  <div class="nav-body">
    <input class="nav-filter" type="search" placeholder="Filter (press /)" aria-label="Filter documents" />
    ${body}
  </div>
</nav>`;
}

function renderToc(headings) {
  const items = headings.filter((h) => h.depth >= 2 && h.depth <= 4);
  if (items.length < 2) return '';
  return `<nav class="toc" aria-label="On this page">
  <p class="toc-title">On this page</p>
  <ol>${items
    .map((h) => `<li data-depth="${h.depth}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
    .join('')}</ol>
</nav>`;
}

function renderTopbar({ crumbs }) {
  return `<div class="topbar">
  ${crumbs ? `<p class="crumbs">${crumbs}</p>` : '<span class="crumbs"></span>'}
  <button class="icon-btn nav-toggle" type="button" aria-expanded="false" aria-controls="doc-nav">Contents</button>
  <button class="icon-btn view-toggle" type="button" data-view-toggle aria-label="Reading layout"><span data-view-label>Pages</span></button>
  <button class="icon-btn" type="button" data-font-toggle aria-label="Toggle body typeface"><span data-font-label>Sans</span></button>
  <button class="icon-btn" type="button" data-theme-toggle aria-label="Colour theme"><span data-theme-label>Auto</span></button>
</div>`;
}

function renderPageNav({ prev, next }) {
  if (!prev && !next) return '';
  return `<nav class="page-nav" aria-label="Adjacent documents">
  ${prev ? `<a href="${escapeHtml(prev.href)}" rel="prev"><span class="label">Previous</span>${escapeHtml(prev.title)}</a>` : '<span></span>'}
  ${next ? `<a href="${escapeHtml(next.href)}" rel="next" style="text-align:right"><span class="label">Next</span>${escapeHtml(next.title)}</a>` : '<span></span>'}
</nav>`;
}

/**
 * The pager under the book. On a wide screen the document is read as pages
 * turned sideways (see "book" in theme.mjs); this bar says where the reader is
 * and turns the page. It is hidden wherever the book layout is not in force.
 */
const BOOK_BAR = `<div class="book-bar" data-book-bar>
  <span class="book-location" data-book-location aria-live="polite"></span>
  <span class="book-nav"><button class="icon-btn" type="button" data-book-prev>Previous</button><button class="icon-btn" type="button" data-book-next>Next</button></span>
</div>`;

const LIGHTBOX = `<dialog class="lightbox" aria-label="Expanded diagram">
  <button class="icon-btn lightbox-close" type="button">Close</button>
  <div data-lightbox-stage></div>
</dialog>`;

/**
 * Assemble a complete HTML document.
 *
 * @param {object} options
 * @param {string} options.content rendered document fragment
 * @param {Array}  options.headings heading list for the on-page TOC
 * @param {Array}  [options.navEntries] documents in the set
 * @param {string} [options.assetHref] external stylesheet href; inlines the CSS when absent
 * @returns {string} full HTML document
 */
export function renderPage({
  title,
  description = '',
  content,
  headings = [],
  navEntries = [],
  current = '',
  brand = 'Documentation',
  brandSub = '',
  crumbs = '',
  prev = null,
  next = null,
  footer = '',
  assetHref = null,
  scriptHref = null,
  extraHead = '',
  bodyScripts = '',
  lang = 'en-GB',
  wide = false,
}) {
  const nav = renderNav({ entries: navEntries, current, brand, brandSub, pageHeadings: headings });
  // With a sidebar the outline is already there; the right-hand list is only
  // the fallback for a page rendered without one.
  const toc = nav ? '' : renderToc(headings);

  const styles = assetHref
    ? `<link rel="stylesheet" href="${escapeHtml(assetHref)}" />`
    : `<style>${THEME_CSS}</style>`;
  const behaviour = scriptHref
    ? `<script src="${escapeHtml(scriptHref)}" defer></script>`
    : `<script>${THEME_JS}</script>`;

  return `<!doctype html>
<html lang="${escapeHtml(lang)}"${''}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeHtml(description)}" />\n` : ''}<meta name="generator" content="comprehend renderer" />
<meta name="color-scheme" content="light dark" />
${styles}
${extraHead}
</head>
<body>
<a class="skip-link" href="#doc-main">Skip to content</a>
<div class="doc-shell"${nav ? '' : ' data-nav="off"'}>
${nav}
<div class="main-column"${toc ? '' : ' data-toc="off"'}>
<main class="doc-content${wide ? ' wide' : ''}" id="doc-main">
${renderTopbar({ crumbs })}
<div class="book" data-book>
${content}
${renderPageNav({ prev, next })}
${footer ? `<footer class="doc-footer">${footer}</footer>` : ''}
</div>
${BOOK_BAR}
</main>
${toc}
</div>
</div>
${LIGHTBOX}
${behaviour}
${bodyScripts}
</body>
</html>
`;
}

export { THEME_CSS, THEME_JS };
