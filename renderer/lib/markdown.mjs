/**
 * Markdown → HTML for documentation sets: a deliberate CommonMark subset plus
 * the extensions design docs actually lean on (tables, task lists, footnotes,
 * GitHub alerts, definition call-outs, fenced-block captions), with raw HTML and
 * inline SVG passed through rather than escaped.
 *
 * Two design commitments worth stating, because they explain the shape of the
 * code:
 *
 * 1. **Placeholder protection.** Inline parsing extracts code spans and raw HTML
 *    into opaque placeholders *before* escaping and emphasis run, then restores
 *    them last. This is what lets `` `<svg>` `` and a live `<svg>` coexist in one
 *    paragraph without either corrupting the other.
 * 2. **Blockquotes are typographic instruments.** The Coherent Architect voice
 *    uses `> **Key Term**: …` to define vocabulary, so that pattern is promoted
 *    to a first-class call-out rather than being rendered as an anonymous quote.
 */

import { highlight, normalizeLang } from './highlight.mjs';

const NUL = String.fromCharCode(0); // placeholder sentinel: cannot occur in markdown source
const PH_OPEN = `${NUL}comprehend:`;
const ALERT_KINDS = { NOTE: 'note', TIP: 'tip', IMPORTANT: 'important', WARNING: 'warning', CAUTION: 'caution' };

export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slugify(text) {
  return (
    String(text)
      .toLowerCase()
      .replace(/<[^>]*>/g, '')
      .replace(/&[a-z]+;/g, '')
      .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'section'
  );
}

/** Slug allocator that keeps anchors unique and stable within a document. */
export function createSlugger() {
  const seen = new Map();
  return (text) => {
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

/** YAML-ish front matter: scalars, inline lists, and `- ` block lists. */
export function parseFrontMatter(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return { meta: {}, body: source };

  const meta = {};
  let key = null;
  for (const line of match[1].split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && key) {
      if (!Array.isArray(meta[key])) meta[key] = [];
      meta[key].push(unquote(item[1]));
      continue;
    }
    const pair = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line);
    if (!pair) continue;
    key = pair[1];
    const raw = pair[2].trim();
    if (raw === '') meta[key] = '';
    else if (/^\[.*\]$/.test(raw)) meta[key] = raw.slice(1, -1).split(',').map((v) => unquote(v.trim())).filter(Boolean);
    else meta[key] = unquote(raw);
  }
  return { meta, body: source.slice(match[0].length) };
}

const unquote = (v) => v.replace(/^['"]|['"]$/g, '');

// ---------------------------------------------------------------------------
// Block parsing
// ---------------------------------------------------------------------------

const RE = {
  fence: /^(\s{0,3})(```+|~~~+)\s*(.*)$/,
  heading: /^(\s{0,3})(#{1,6})\s+(.*?)\s*#*\s*$/,
  hr: /^\s{0,3}((?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/,
  quote: /^(\s{0,3})>\s?(.*)$/,
  bullet: /^(\s*)([-*+])(\s+)(.*)$/,
  ordered: /^(\s*)(\d{1,9})([.)])(\s+)(.*)$/,
  tableDelim: /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/,
  footnoteDef: /^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/,
  linkDef: /^\s{0,3}\[([^\]]+)\]:\s*(\S+)(?:\s+["'(](.*)["')])?\s*$/,
  htmlBlockStart: /^\s{0,3}<(\/?)([a-zA-Z][\w:.-]*)/,
  container: /^\s{0,3}:::\s*([a-zA-Z][\w-]*)?\s*(.*)$/,
};

const INLINE_HTML_TAGS = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark',
  'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'img',
]);

/** Fence info strings carry more than a language: `js title="server.mjs"`. */
function parseFenceInfo(info) {
  const attrs = {};
  const rest = info.replace(/(\w+)\s*=\s*("([^"]*)"|'([^']*)'|(\S+))/g, (_, key, __, dq, sq, bare) => {
    attrs[key.toLowerCase()] = dq ?? sq ?? bare;
    return '';
  });
  const words = rest.trim().split(/\s+/).filter(Boolean);
  return { lang: words[0] ?? '', flags: new Set(words.slice(1).map((w) => w.toLowerCase())), attrs };
}

function dedent(lines, width) {
  return lines.map((line) => {
    let removed = 0;
    let i = 0;
    while (i < line.length && removed < width) {
      if (line[i] === ' ') removed += 1;
      else if (line[i] === '\t') removed += 4;
      else break;
      i += 1;
    }
    return line.slice(i);
  });
}

const isBlank = (line) => /^\s*$/.test(line);

function startsNewBlock(line) {
  return (
    RE.fence.test(line) ||
    RE.heading.test(line) ||
    RE.hr.test(line) ||
    RE.quote.test(line) ||
    RE.bullet.test(line) ||
    RE.ordered.test(line) ||
    RE.container.test(line) ||
    RE.footnoteDef.test(line) ||
    (RE.htmlBlockStart.test(line) && !INLINE_HTML_TAGS.has(RE.htmlBlockStart.exec(line)[2].toLowerCase()))
  );
}

/**
 * @param {string[]} lines
 * @param {{footnotes: Map, linkDefs: Map}} ctx shared across nested calls
 * @returns {object[]} block tokens
 */
function parseBlocks(lines, ctx) {
  const tokens = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      i += 1;
      continue;
    }

    // Fenced code / mermaid / embedded HTML+SVG blocks
    const fence = RE.fence.exec(line);
    if (fence) {
      const marker = fence[2][0].repeat(3);
      const info = parseFenceInfo(fence[3]);
      const body = [];
      i += 1;
      while (i < lines.length && !new RegExp(`^\\s{0,3}${marker[0] === '`' ? '`' : '~'}{${fence[2].length},}\\s*$`).test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // closing fence
      const lang = normalizeLang(info.lang);
      const text = dedent(body, fence[1].length).join('\n');
      if (info.lang.toLowerCase() === 'mermaid') tokens.push({ type: 'mermaid', text, attrs: info.attrs });
      else if (lang === 'markup' && info.flags.has('render')) tokens.push({ type: 'html', text });
      else tokens.push({ type: 'code', lang: info.lang.trim(), text, attrs: info.attrs });
      continue;
    }

    // Custom containers: ::: figure / ::: columns / ::: note
    const container = RE.container.exec(line);
    if (container && container[1]) {
      const body = [];
      let depth = 1;
      i += 1;
      while (i < lines.length) {
        const inner = RE.container.exec(lines[i]);
        if (inner) {
          if (inner[1]) depth += 1;
          else if (--depth === 0) { i += 1; break; }
        }
        body.push(lines[i]);
        i += 1;
      }
      tokens.push({ type: 'container', kind: container[1].toLowerCase(), title: container[2].trim(), tokens: parseBlocks(body, ctx) });
      continue;
    }

    const heading = RE.heading.exec(line);
    if (heading) {
      tokens.push({ type: 'heading', depth: heading[2].length, text: heading[3] });
      i += 1;
      continue;
    }

    if (RE.hr.test(line)) {
      tokens.push({ type: 'hr' });
      i += 1;
      continue;
    }

    const footnote = RE.footnoteDef.exec(line);
    if (footnote) {
      const body = [footnote[2]];
      i += 1;
      while (i < lines.length && (isBlank(lines[i]) ? !isBlank(lines[i + 1] ?? '') && /^\s{2,}/.test(lines[i + 1] ?? '') : /^\s{2,}\S/.test(lines[i]))) {
        body.push(lines[i].replace(/^\s{2,}/, ''));
        i += 1;
      }
      ctx.footnotes.set(footnote[1], parseBlocks(body, ctx));
      continue;
    }

    const linkDef = RE.linkDef.exec(line);
    if (linkDef && !RE.footnoteDef.test(line)) {
      ctx.linkDefs.set(linkDef[1].toLowerCase(), { href: linkDef[2].replace(/^<|>$/g, ''), title: linkDef[3] });
      i += 1;
      continue;
    }

    // Blockquote (with GitHub alert / key-term promotion)
    if (RE.quote.test(line)) {
      const body = [];
      while (i < lines.length && (RE.quote.test(lines[i]) || (!isBlank(lines[i]) && body.length && !startsNewBlock(lines[i])))) {
        const m = RE.quote.exec(lines[i]);
        body.push(m ? m[2] : lines[i]);
        i += 1;
      }
      tokens.push(makeQuote(body, ctx));
      continue;
    }

    // Tables: a header row followed by a delimiter row
    if (line.includes('|') && i + 1 < lines.length && RE.tableDelim.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]).map((cell) => {
        const left = cell.startsWith(':');
        const right = cell.endsWith(':');
        return left && right ? 'center' : right ? 'right' : left ? 'left' : null;
      });
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && !isBlank(lines[i])) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      tokens.push({ type: 'table', header, align, rows, caption: null });
      continue;
    }

    // Lists
    if (RE.bullet.test(line) || RE.ordered.test(line)) {
      const [list, next] = parseList(lines, i, ctx);
      tokens.push(list);
      i = next;
      continue;
    }

    // Raw HTML block (including inline SVG)
    const htmlStart = RE.htmlBlockStart.exec(line);
    if (htmlStart && !INLINE_HTML_TAGS.has(htmlStart[2].toLowerCase())) {
      const tag = htmlStart[2];
      const body = [];
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
      const openRe = new RegExp(`<${tag}[\\s>/]`, 'gi');
      let depth = 0;
      let closed = false;
      while (i < lines.length) {
        const current = lines[i];
        body.push(current);
        i += 1;
        depth += (current.match(openRe) ?? []).length;
        depth -= (current.match(new RegExp(`</${tag}\\s*>`, 'gi')) ?? []).length;
        if (closeRe.test(current) && depth <= 0) { closed = true; break; }
        if (!closed && depth <= 0 && isBlank(lines[i] ?? '')) break;
      }
      tokens.push({ type: 'html', text: body.join('\n') });
      continue;
    }

    if (line.startsWith('<!--')) {
      const body = [];
      while (i < lines.length) {
        body.push(lines[i]);
        const done = lines[i].includes('-->');
        i += 1;
        if (done) break;
      }
      tokens.push({ type: 'html', text: body.join('\n') });
      continue;
    }

    // Paragraph
    const para = [];
    while (i < lines.length && !isBlank(lines[i]) && !startsNewBlock(lines[i])) {
      para.push(lines[i]);
      i += 1;
    }
    if (para.length) tokens.push({ type: 'paragraph', text: para.join('\n') });
    else i += 1;
  }

  return tokens;
}

function splitRow(row) {
  let line = row.trim();
  if (line.startsWith('|')) line = line.slice(1);
  if (line.endsWith('|') && !line.endsWith('\\|')) line = line.slice(0, -1);
  const cells = [];
  let cell = '';
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '\\' && line[i + 1] === '|') { cell += '|'; i += 1; continue; }
    if (line[i] === '|') { cells.push(cell.trim()); cell = ''; continue; }
    cell += line[i];
  }
  cells.push(cell.trim());
  return cells;
}

/** Promote GitHub alerts and `> **Term**: …` definitions to call-outs. */
function makeQuote(body, ctx) {
  const first = body[0] ?? '';
  const alert = /^\s*\[!(\w+)\]\s*(.*)$/.exec(first);
  if (alert && ALERT_KINDS[alert[1].toUpperCase()]) {
    const rest = [alert[2], ...body.slice(1)].filter((line, idx) => idx > 0 || line.trim() !== '');
    return {
      type: 'callout',
      kind: ALERT_KINDS[alert[1].toUpperCase()],
      label: alert[1][0].toUpperCase() + alert[1].slice(1).toLowerCase(),
      tokens: parseBlocks(rest, ctx),
    };
  }

  const term = /^\s*\*\*(.+?)\*\*\s*(?::|—|–)\s*(.*)$/.exec(first);
  if (term) {
    return {
      type: 'callout',
      kind: 'term',
      label: term[1],
      tokens: parseBlocks([term[2], ...body.slice(1)], ctx),
    };
  }

  return { type: 'blockquote', tokens: parseBlocks(body, ctx) };
}

function parseList(lines, start, ctx) {
  const first = RE.bullet.exec(lines[start]) ?? RE.ordered.exec(lines[start]);
  const ordered = !RE.bullet.test(lines[start]);
  const startNumber = ordered ? Number(first[2]) : 1;
  const items = [];
  let i = start;
  let loose = false;

  // A marker of the *other* kind starts a sibling list, not a further item of
  // this one — so it must not make this list loose either.
  const sameMarker = (line) => (ordered ? RE.ordered.test(line) : RE.bullet.test(line));

  while (i < lines.length) {
    const match = ordered ? RE.ordered.exec(lines[i]) : RE.bullet.exec(lines[i]);
    if (!match) break;

    const indent = match[1].length;
    if (indent >= 4 && items.length === 0) break;

    const markerWidth = ordered ? match[1].length + match[2].length + 1 + match[4].length : match[1].length + 1 + match[3].length;
    const content = [ordered ? match[5] : match[4]];
    i += 1;

    // Continuation lines: indented further than the marker, or lazy paragraph text.
    let trailingBlank = 0;
    while (i < lines.length) {
      if (isBlank(lines[i])) {
        trailingBlank += 1;
        i += 1;
        continue;
      }
      const indented = /^\s*/.exec(lines[i])[0].length >= Math.max(2, markerWidth);
      const isNextItem = sameMarker(lines[i]);
      if (indented) {
        if (trailingBlank) { content.push(''); loose = true; }
        trailingBlank = 0;
        content.push(lines[i]);
        i += 1;
        continue;
      }
      if (!trailingBlank && !isNextItem && !startsNewBlock(lines[i])) {
        content.push(lines[i]); // lazy continuation
        i += 1;
        continue;
      }
      if (trailingBlank && isNextItem) loose = true;
      break;
    }

    const dedented = dedent(content, markerWidth);
    const task = /^\[([ xX])\]\s+/.exec(dedented[0] ?? '');
    if (task) dedented[0] = dedented[0].slice(task[0].length);
    items.push({ tokens: parseBlocks(dedented, ctx), task: task ? task[1].toLowerCase() === 'x' : null });
    if (trailingBlank && !sameMarker(lines[i] ?? '')) break;
  }

  return [{ type: 'list', ordered, start: startNumber, loose, items }, i];
}

// ---------------------------------------------------------------------------
// Inline parsing
// ---------------------------------------------------------------------------

/**
 * Emphasis, by CommonMark's delimiter-run algorithm rather than by regex.
 *
 * The motivating case is ordinary prose: `**capture *what* was built but lose
 * *why*** —`. A regex pass that matches `**…**` first consumes two of the three
 * closing asterisks, leaving a stray `*` that the emphasis pass then pairs with
 * the *previous* opener — emitting `<em>why</strong></em>`, crossed tags that no
 * amount of ordering the regexes fixes. The delimiter stack gets it right
 * because it decides pairings with the whole run in view, and because wrapping a
 * *range* of nodes makes correct nesting structural rather than incidental.
 *
 * Implements: left/right-flanking classification, the intraword `_` restriction
 * (so `snake_case_names` survives), strong-before-em preference, and the rule of
 * three.
 */
function parseEmphasis(src) {
  const isWs = (c) => c === undefined || /\s/.test(c);
  const isPunct = (c) => c !== undefined && /[\p{P}\p{S}]/u.test(c);

  // --- tokenise into text and delimiter runs -------------------------------
  const nodes = [];
  let text = '';
  for (let i = 0; i < src.length; ) {
    const char = src[i];
    if (char !== '*' && char !== '_') {
      text += char;
      i += 1;
      continue;
    }
    let count = 0;
    while (src[i + count] === char) count += 1;

    const prev = i > 0 ? src[i - 1] : undefined;
    const next = src[i + count];
    const leftFlanking = !isWs(next) && (!isPunct(next) || isWs(prev) || isPunct(prev));
    const rightFlanking = !isWs(prev) && (!isPunct(prev) || isWs(next) || isPunct(next));

    if (text) { nodes.push({ type: 'text', value: text }); text = ''; }
    nodes.push({
      type: 'delim',
      char,
      count,
      original: count,
      canOpen: char === '*' ? leftFlanking : leftFlanking && (!rightFlanking || isPunct(prev)),
      canClose: char === '*' ? rightFlanking : rightFlanking && (!leftFlanking || isPunct(next)),
    });
    i += count;
  }
  if (text) nodes.push({ type: 'text', value: text });

  // --- pair delimiters, innermost first ------------------------------------
  let index = 0;
  while (index < nodes.length) {
    const closer = nodes[index];
    if (closer.type !== 'delim' || !closer.canClose || closer.count === 0) {
      index += 1;
      continue;
    }

    let openerAt = -1;
    for (let back = index - 1; back >= 0; back -= 1) {
      const candidate = nodes[back];
      if (candidate.type !== 'delim' || candidate.char !== closer.char) continue;
      if (!candidate.canOpen || candidate.count === 0) continue;
      // Rule of three: when either run can both open and close, a combined
      // length divisible by three does not pair — this is what stops
      // `*foo**bar**baz*` from mis-nesting.
      const eitherIsBoth = closer.canOpen || candidate.canClose;
      const sumDivisible = (closer.original + candidate.original) % 3 === 0;
      const bothDivisible = closer.original % 3 === 0 && candidate.original % 3 === 0;
      if (eitherIsBoth && sumDivisible && !bothDivisible) continue;
      openerAt = back;
      break;
    }

    if (openerAt === -1) {
      closer.canClose = false; // cannot pair; stop reconsidering it
      index += 1;
      continue;
    }

    const opener = nodes[openerAt];
    const use = closer.count >= 2 && opener.count >= 2 ? 2 : 1;
    const wrapped = nodes.splice(openerAt + 1, index - openerAt - 1, {
      type: 'tag',
      tag: use === 2 ? 'strong' : 'em',
      children: [],
    });
    nodes[openerAt + 1].children = wrapped;
    opener.count -= use;
    closer.count -= use;
    index = openerAt + 2; // the closer's new position; it may still have length
  }

  const serialise = (list) =>
    list
      .map((node) =>
        node.type === 'text'
          ? node.value
          : node.type === 'delim'
            ? node.char.repeat(node.count)
            : `<${node.tag}>${serialise(node.children)}</${node.tag}>`,
      )
      .join('');

  return serialise(nodes);
}

function inline(text, ctx) {
  const slots = [];
  const stash = (html) => {
    slots.push(html);
    return `${PH_OPEN}${slots.length - 1}${NUL}`;
  };

  let src = String(text);

  // 1. Protect code spans, raw HTML, and autolinks from every later pass.
  //
  // The closing delimiter must be a backtick run of *exactly* the opening
  // length — hence lookarounds on both sides. Without them, a single-backtick
  // span containing a longer run (`` ` ```mermaid ` ``, which documentation
  // about markdown is full of) closes on the last backtick of the inner run,
  // and every code span after it in the paragraph pairs up one delimiter out of
  // phase. The visible symptom is an example `![alt](x.svg)` rendering as a
  // live image.
  src = src.replace(/(?<!`)(`+)([\s\S]*?)(?<!`)\1(?!`)/g, (_, ticks, code) =>
    stash(`<code>${escapeHtml(code.replace(/^ | $/g, ''))}</code>`),
  );
  src = src.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/g, (_, url) => stash(`<a href="${escapeHtml(url)}">${escapeHtml(url.replace(/^mailto:/, ''))}</a>`));
  src = src.replace(/<!--[\s\S]*?-->/g, (m) => stash(ctx.sanitize(m)));
  src = src.replace(/<\/?[a-zA-Z][\w:.-]*(?:"[^"]*"|'[^']*'|[^>"'])*>/g, (m) => stash(ctx.sanitize(m)));

  // 2. Escape everything that remains, then re-introduce structure.
  src = src.replace(/&(?![a-zA-Z]+;|#\d+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Escaped punctuation
  src = src.replace(/\\([\\`*_{}[\]()#+\-.!|~<>])/g, (_, ch) => stash(escapeHtml(ch)));

  // Footnote references
  src = src.replace(/\[\^([^\]]+)\]/g, (m, id) => {
    if (!ctx.footnotes.has(id)) return m;
    const order = ctx.footnoteOrder;
    if (!order.includes(id)) order.push(id);
    const n = order.indexOf(id) + 1;
    return stash(`<sup class="footnote-ref"><a href="#fn-${slugify(id)}" id="fnref-${slugify(id)}" aria-describedby="footnotes-label">${n}</a></sup>`);
  });

  // Images (before links: they share the bracket grammar)
  src = src.replace(/!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+["']([^"']*)["'])?\s*\)/g, (_, alt, href, title) =>
    stash(ctx.renderImage({ alt, href, title })),
  );

  // Inline and reference links
  src = src.replace(/\[([^\]]+)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+["']([^"']*)["'])?\s*\)/g, (_, label, href, title) => {
    const url = ctx.resolveLink(href.replace(/^<|>$/g, ''));
    const attrs = [`href="${escapeHtml(url)}"`];
    if (title) attrs.push(`title="${escapeHtml(title)}"`);
    if (/^[a-z]+:\/\//i.test(url)) attrs.push('rel="noopener noreferrer"');
    return `${stash(`<a ${attrs.join(' ')}>`)}${label}${stash('</a>')}`;
  });
  src = src.replace(/\[([^\]]+)\]\[([^\]]*)\]/g, (m, label, ref) => {
    const def = ctx.linkDefs.get((ref || label).toLowerCase());
    if (!def) return m;
    const url = ctx.resolveLink(def.href);
    return `${stash(`<a href="${escapeHtml(url)}"${def.title ? ` title="${escapeHtml(def.title)}"` : ''}>`)}${label}${stash('</a>')}`;
  });

  // Fixed-length markers are unambiguous enough for a regex.
  src = src
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/==(?=\S)([\s\S]*?\S)==/g, '<mark>$1</mark>');

  // `*`/`_` are not: see parseEmphasis.
  src = parseEmphasis(src);

  // Hard line breaks
  src = src.replace(/ {2,}\n|\\\n/g, '<br />\n');

  // 3. Restore protected content (placeholders can nest one level via links).
  for (let pass = 0; pass < 3 && src.includes(PH_OPEN); pass += 1) {
    src = src.replace(new RegExp(`${PH_OPEN}(\\d+)${NUL}`, 'g'), (_, n) => slots[Number(n)] ?? '');
  }
  return src;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const CALLOUT_ICONS = {
  note: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5A6.5 6.5 0 1 0 8 14.5 6.5 6.5 0 0 0 8 1.5Zm0 3a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8ZM7.1 7.4h1.8v4.2H7.1Z"/></svg>',
  tip: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2a4.6 4.6 0 0 0-2.7 8.3v1.3c0 .4.3.7.7.7h4c.4 0 .7-.3.7-.7V9.5A4.6 4.6 0 0 0 8 1.2ZM6.3 13h3.4v.8c0 .4-.3.7-.7.7H7c-.4 0-.7-.3-.7-.7Z"/></svg>',
  important: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.6C2 2 2.5 1.5 3.1 1.5h9.8c.6 0 1.1.5 1.1 1.1v7.6c0 .6-.5 1.1-1.1 1.1H6.4L3 14.2V11.3h-.9V2.6ZM7.1 3.6h1.8v4.2H7.1Zm.9 5.5a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z"/></svg>',
  warning: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8.7 1.9a.8.8 0 0 0-1.4 0L1 13.1a.8.8 0 0 0 .7 1.2h12.6a.8.8 0 0 0 .7-1.2ZM7.1 5.4h1.8v4.2H7.1Zm.9 5.5a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z"/></svg>',
  caution: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.4 1.5h5.2L14.5 5.4v5.2L10.6 14.5H5.4L1.5 10.6V5.4Zm1.7 3h1.8v4.2H7.1Zm.9 5.5a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z"/></svg>',
  term: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.8h7.2L13 4.6V14a.7.7 0 0 1-.7.7H3a.7.7 0 0 1-.7-.7V2.5A.7.7 0 0 1 3 1.8Zm1.6 4.4v1.4h6.2V6.2Zm0 3v1.4h4.3V9.2Z"/></svg>',
};

function renderTokens(tokens, ctx, { tight = false } = {}) {
  const out = [];

  for (const token of tokens) {
    switch (token.type) {
      case 'heading': {
        const html = inline(token.text, ctx);
        const id = ctx.slug(token.text);
        ctx.headings.push({ depth: token.depth, id, text: stripTags(html) });
        out.push(
          `<h${token.depth} id="${id}">${html}` +
            `<a class="heading-anchor" href="#${id}" aria-label="Permalink to this section">#</a></h${token.depth}>`,
        );
        break;
      }
      case 'paragraph': {
        const html = inline(token.text, ctx);
        out.push(tight ? html : `<p>${html}</p>`);
        break;
      }
      case 'code': {
        const lang = normalizeLang(token.lang);
        const label = token.attrs?.title ?? (token.lang ? token.lang.trim() : '');
        out.push(
          `<figure class="code-block"${lang ? ` data-lang="${escapeHtml(lang)}"` : ''}>` +
            (label ? `<figcaption>${escapeHtml(label)}</figcaption>` : '') +
            `<button class="copy-btn" type="button" data-copy aria-label="Copy code">Copy</button>` +
            `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${highlight(token.text, token.lang)}</code></pre>` +
            `</figure>`,
        );
        break;
      }
      case 'mermaid':
        out.push(ctx.renderMermaid(token.text, token.attrs ?? {}));
        break;
      case 'html':
        out.push(ctx.renderHtmlBlock(token.text));
        break;
      case 'hr':
        out.push('<hr />');
        break;
      case 'blockquote':
        out.push(`<blockquote>${renderTokens(token.tokens, ctx)}</blockquote>`);
        break;
      case 'callout':
        out.push(
          `<aside class="callout callout-${token.kind}" role="note">` +
            `<p class="callout-label">${CALLOUT_ICONS[token.kind] ?? ''}<span>${inline(token.label, ctx)}</span></p>` +
            `<div class="callout-body">${renderTokens(token.tokens, ctx)}</div>` +
            `</aside>`,
        );
        break;
      case 'container':
        out.push(ctx.renderContainer(token, (inner, opts) => renderTokens(inner, ctx, opts)));
        break;
      case 'list': {
        const tag = token.ordered ? 'ol' : 'ul';
        const attrs = [];
        if (token.ordered && token.start !== 1) attrs.push(`start="${token.start}"`);
        const hasTasks = token.items.some((item) => item.task !== null);
        if (hasTasks) attrs.push('class="task-list"');
        const items = token.items
          .map((item) => {
            const box =
              item.task === null
                ? ''
                : `<input type="checkbox" disabled${item.task ? ' checked' : ''} /> `;
            const body = renderTokens(item.tokens, ctx, { tight: !token.loose });
            return `<li${item.task !== null ? ' class="task-item"' : ''}>${box}${body}</li>`;
          })
          .join('\n');
        out.push(`<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>\n${items}\n</${tag}>`);
        break;
      }
      case 'table': {
        const head = token.header
          .map((cell, idx) => `<th${token.align[idx] ? ` style="text-align:${token.align[idx]}"` : ''}>${inline(cell, ctx)}</th>`)
          .join('');
        const body = token.rows
          .map(
            (row) =>
              `<tr>${token.header
                .map((_, idx) => `<td${token.align[idx] ? ` style="text-align:${token.align[idx]}"` : ''}>${inline(row[idx] ?? '', ctx)}</td>`)
                .join('')}</tr>`,
          )
          .join('\n');
        out.push(
          `<div class="table-wrap" tabindex="0" role="region" aria-label="Table">` +
            `<table><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table></div>`,
        );
        break;
      }
      default:
        break;
    }
  }

  return out.join('\n');
}

const stripTags = (html) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();

function renderFootnotes(ctx) {
  if (!ctx.footnoteOrder.length) return '';
  const items = ctx.footnoteOrder
    .map((id) => {
      const body = renderTokens(ctx.footnotes.get(id) ?? [], ctx, { tight: true });
      return `<li id="fn-${slugify(id)}">${body} <a class="footnote-back" href="#fnref-${slugify(id)}" aria-label="Back to reference">↩</a></li>`;
    })
    .join('\n');
  return `<section class="footnotes" role="doc-endnotes"><h2 id="footnotes-label">Notes</h2><ol>\n${items}\n</ol></section>`;
}

/**
 * Report paragraphs that appear hard-wrapped to a column width.
 *
 * Markdown reflows a single newline inside a paragraph into a space, so a
 * hard-wrapped document renders perfectly while its source reads as prose with
 * breaks at arbitrary points — unpleasant to edit, noisy to diff, and preserved
 * as ragged lines by converters that are not full markdown renderers. The defect
 * is therefore invisible in the artefact people check, which is why it wants a
 * mechanical check.
 *
 * Conservative by design: a paragraph is only flagged when an interior line ends
 * without sentence-ending punctuation *and* is long enough to look like a
 * deliberate wrap, so intentional short breaks are left alone.
 *
 * @param {string} source markdown text
 * @returns {Array<{line:number, text:string}>} first offending line per paragraph
 */
export function findWrappedParagraphs(source, { includeListItems = true } = {}) {
  const { body } = parseFrontMatter(String(source).replace(/\r\n?/g, '\n'));
  const offset = String(source).replace(/\r\n?/g, '\n').split('\n').length - body.split('\n').length;
  const lines = body.split('\n');
  const found = [];

  let inFence = false;
  let paragraphStart = -1;
  let flagged = false;

  const flush = () => { paragraphStart = -1; flagged = false; };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (RE.fence.test(line)) { inFence = !inFence; flush(); continue; }
    if (inFence) continue;

    const structural =
      isBlank(line) ||
      RE.heading.test(line) ||
      RE.hr.test(line) ||
      RE.quote.test(line) ||
      RE.bullet.test(line) ||
      RE.ordered.test(line) ||
      RE.container.test(line) ||
      RE.footnoteDef.test(line) ||
      RE.linkDef.test(line) ||
      line.includes('|') ||
      /^\s{0,3}</.test(line) ||
      // An indented line continues the block above it — a list item's body, most
      // often. Conventional markdown tolerates a wrapped list item, but a reader
      // of the *source* still sees the break, which is the whole complaint this
      // check exists to answer. Reported unless explicitly excluded.
      (!includeListItems && /^\s+\S/.test(line));

    if (structural) { flush(); continue; }

    if (paragraphStart === -1) { paragraphStart = i; continue; }

    // A continuation line means the previous line broke mid-paragraph.
    if (!flagged) {
      const raw = lines[i - 1];
      const previous = raw.trimEnd();
      // An explicit hard break (two trailing spaces, or a trailing backslash) is
      // an intended newline — test the raw line, since trimming destroys the
      // very signal that distinguishes it from a wrap.
      const intentionalBreak = / {2,}$/.test(raw) || previous.endsWith('\\');
      const wrapped = !intentionalBreak && previous.length >= 45 && !/[.!?:;)\]"'`]$/.test(previous);
      if (wrapped) {
        found.push({ line: paragraphStart + offset + 1, text: lines[paragraphStart].trim().slice(0, 60) });
        flagged = true;
      }
    }
  }

  return found;
}

/**
 * Render one markdown document to an HTML fragment.
 *
 * @param {string} source markdown text (front matter allowed)
 * @param {object} [hooks]
 * @param {(text:string, attrs:object)=>string} [hooks.renderMermaid]
 * @param {(html:string)=>string} [hooks.sanitize]
 * @param {(href:string)=>string} [hooks.resolveLink]
 * @param {(img:{alt:string,href:string,title?:string})=>string} [hooks.renderImage]
 * @returns {{html:string, headings:Array, title:string|null, meta:object}}
 */
export function renderMarkdown(source, hooks = {}) {
  const { meta, body } = parseFrontMatter(String(source).replace(/\r\n?/g, '\n'));
  const slug = hooks.slugger ?? createSlugger();
  const sanitize = hooks.sanitize ?? ((html) => html);

  const ctx = {
    headings: [],
    footnotes: new Map(),
    footnoteOrder: [],
    linkDefs: new Map(),
    slug,
    sanitize,
    resolveLink: hooks.resolveLink ?? ((href) => href),
    renderImage:
      hooks.renderImage ??
      (({ alt, href, title }) =>
        `<img src="${escapeHtml(href)}" alt="${escapeHtml(alt)}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy" />`),
    renderMermaid:
      hooks.renderMermaid ??
      ((text) => `<pre class="mermaid">${escapeHtml(text)}</pre>`),
    renderHtmlBlock: hooks.renderHtmlBlock ?? ((html) => sanitize(html)),
    renderContainer: hooks.renderContainer ?? defaultContainer,
  };

  const lines = body.split('\n');
  const tokens = parseBlocks(lines, ctx);
  const html = renderTokens(tokens, ctx) + renderFootnotes(ctx);
  const firstH1 = ctx.headings.find((h) => h.depth === 1);

  return { html, headings: ctx.headings, title: meta.title ?? firstH1?.text ?? null, meta };
}

function defaultContainer(token, render) {
  const body = render(token.tokens);
  if (token.kind === 'columns' || token.kind === 'grid') {
    return `<div class="doc-${token.kind}">${body}</div>`;
  }
  if (token.kind === 'flow') return flowContainer(token, render);
  if (token.kind === 'figure') {
    return `<figure class="doc-figure">${body}${token.title ? `<figcaption>${escapeHtml(token.title)}</figcaption>` : ''}</figure>`;
  }
  if (CALLOUT_ICONS[token.kind]) {
    return (
      `<aside class="callout callout-${token.kind}" role="note">` +
      `<p class="callout-label">${CALLOUT_ICONS[token.kind]}<span>${escapeHtml(token.title || token.kind)}</span></p>` +
      `<div class="callout-body">${body}</div></aside>`
    );
  }
  return `<div class="doc-block doc-${escapeHtml(token.kind)}">${body}</div>`;
}

/**
 * `::: flow <title>`: one or more use cases, each an ordered list of steps,
 * drawn as lanes a reader can step through.
 *
 *     ::: flow One engine, approached from two ends
 *     **Predict a return**: structured facts in, assessment lines out.
 *
 *     1. **facts.json**: A customer's structured facts go in.
 *     2. **main.ts**: The only place that touches the filesystem.
 *
 *     **Verify a scanned assessment**: does the engine reproduce the answers?
 *
 *     1. **scanned assessment**: Carries the inputs and the printed answers.
 *     :::
 *
 * A bold paragraph names a use case; the ordered list after it is its steps,
 * and each step opens with a bold short label. A label that appears in more
 * than one use case is a shared step, which is the whole point of the figure:
 * no identifiers to keep in step, the same name simply means the same thing.
 *
 * The markup written here is complete on its own (named, numbered lists), so
 * print and a reader without scripts lose nothing. THEME_JS turns it into the
 * compact lanes and the blow-up; see "flow" there.
 */
function flowContainer(token, render) {
  const cases = [];
  let pending = { name: '', lede: '' };
  for (const block of token.tokens) {
    if (block.type === 'paragraph') {
      const html = render([block]).trim();
      const match = /^<p><strong>([\s\S]*?)<\/strong>\s*(?:[:\u2014\u2013-]\s*)?([\s\S]*?)<\/p>$/.exec(html);
      pending = match ? { name: match[1], lede: match[2] } : { name: html.replace(/^<p>|<\/p>$/g, ''), lede: '' };
    } else if (block.type === 'list' && block.ordered) {
      const steps = block.items.map((item) => {
        const html = render(item.tokens, { tight: true }).trim();
        const match = /^(?:<p>)?<strong>([\s\S]*?)<\/strong>\s*(?:[:\u2014\u2013-]\s*)?([\s\S]*?)(?:<\/p>)?$/.exec(html);
        return match ? { label: match[1], text: match[2] } : { label: '', text: html };
      });
      cases.push({ ...pending, steps });
      pending = { name: '', lede: '' };
    }
  }
  if (!cases.length) return `<div class="doc-block doc-flow">${render(token.tokens)}</div>`;

  const sections = cases
    .map(
      (kase) =>
        `<section class="flow-case" data-flow-case>` +
        (kase.name ? `<p class="flow-case-name" data-flow-name>${kase.name}</p>` : '') +
        (kase.lede ? `<p class="flow-lede" data-flow-lede>${kase.lede}</p>` : '') +
        `<ol class="flow-steps">` +
        kase.steps
          .map(
            (step) =>
              `<li data-flow-step><strong class="flow-label" data-flow-label>${step.label}</strong>` +
              `<span class="flow-text" data-flow-text>${step.text}</span></li>`,
          )
          .join('') +
        `</ol></section>`,
    )
    .join('');
  return (
    `<figure class="flow" data-flow>` +
    `<div class="flow-preview" data-flow-preview hidden></div>` +
    `<div class="flow-cases">${sections}</div>` +
    (token.title ? `<figcaption data-flow-title>${escapeHtml(token.title)}</figcaption>` : '') +
    `</figure>`
  );
}
