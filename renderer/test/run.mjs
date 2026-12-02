#!/usr/bin/env node
/**
 * Test suite for the renderer. No framework — plain assertions, one file, run
 * with `node renderer/test/run.mjs`. That is a deliberate extension of the
 * no-dependency rule: a test suite that needs an installed runner is one more
 * thing that can stop working in a clean checkout.
 *
 * The suite covers what assertions *can* cover — parsing, escaping, sanitising,
 * site assembly, and the voice-file invariant. It cannot see typography, which
 * is why the skills require a human (or a browser) to look at the output.
 */

import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

import { renderMarkdown, createSlugger, parseFrontMatter, slugify, findWrappedParagraphs } from '../lib/markdown.mjs';
import { extractAnchors, buildManifest, resolveManifest } from '../lib/anchors.mjs';
import { sanitizeHtml, prepareInlineSvg } from '../lib/sanitize.mjs';
import { highlight, normalizeLang } from '../lib/highlight.mjs';
import { THEME_CSS, THEME_JS, PALETTE, DARK_PALETTE } from '../lib/theme.mjs';
import { renderPage } from '../lib/page.mjs';
import { createMermaidCollector, renderMermaidBlocks, resolveMermaidMode, mermaidPlaceholderPattern, MERMAID_LIGHT_VARIABLES, MERMAID_DARK_VARIABLES } from '../lib/mermaid.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const RENDERER = join(HERE, '..', 'comprehend-render.mjs');

let passed = 0;
const failures = [];
let group = '';

const describe = (name) => { group = name; };
const ok = (name, condition, detail = '') => {
  if (condition) passed += 1;
  else failures.push(`${group} › ${name}${detail ? `\n    ${detail}` : ''}`);
};
const includes = (name, haystack, needle) =>
  ok(name, String(haystack).includes(needle), `expected to find: ${needle}`);
const excludes = (name, haystack, needle) =>
  ok(name, !String(haystack).includes(needle), `expected NOT to find: ${needle}`);

const render = (markdown, hooks = {}) =>
  renderMarkdown(markdown, { sanitize: sanitizeHtml, slugger: createSlugger(), ...hooks });

const VOID_TAGS = new Set([
  'br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'track', 'area', 'base', 'col', 'embed', 'param', 'wbr',
  'circle', 'rect', 'path', 'stop', 'use', 'line', 'polygon', 'polyline', 'ellipse', 'text', 'tspan', 'feGaussianBlur',
]);

/**
 * Walk a document's tags and report the first nesting violation, or null.
 * Deliberately ignores `<pre>`, `<script>`, `<style>` and comments, whose
 * contents are text rather than markup.
 *
 * @returns {string|null} description of the first problem found
 */
function findUnbalancedTag(html) {
  const markup = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const stack = [];
  for (const match of markup.matchAll(/<(\/?)([a-zA-Z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) {
    const [, slash, tag, , selfClosing] = match;
    const name = tag.toLowerCase();
    if (VOID_TAGS.has(name) || selfClosing === '/' || name === '!doctype') continue;
    if (slash === '/') {
      if (stack.length && stack[stack.length - 1] === name) stack.pop();
      else return `closing </${name}> but innermost open element is <${stack[stack.length - 1] ?? 'nothing'}>`;
    } else {
      stack.push(name);
    }
  }
  return stack.length ? `unclosed: ${stack.slice(-4).join(' > ')}` : null;
}

// ---------------------------------------------------------------- markdown

describe('markdown: inline');
{
  const { html } = render('A **bold** and *italic* and `code <b>` and ~~gone~~ and ==hot==.');
  includes('bold', html, '<strong>bold</strong>');
  includes('italic', html, '<em>italic</em>');
  includes('code span escaped', html, '<code>code &lt;b&gt;</code>');
  includes('strikethrough', html, '<del>gone</del>');
  includes('highlight', html, '<mark>hot</mark>');

  const snake = render('use snake_case_names and 2*3*4 maths').html;
  includes('intraword underscore preserved', snake, 'snake_case_names');
  // Only `_` is intraword-protected. CommonMark *does* emphasise `2*3*4` as
  // `2<em>3</em>4`, and GitHub renders the same markdown — so matching the spec
  // beats matching intuition. Authors escape it (`2\*3\*4`) or use backticks.
  includes('intraword asterisk matches CommonMark', snake, '2<em>3</em>4');

  const escaped = render('literal \\*not italic\\* and \\`not code\\`').html;
  includes('escaped asterisks', escaped, '*not italic*');
  excludes('escaped asterisks did not emphasise', escaped, '<em>not italic</em>');

  const entity = render('A & B, <https://x.test/a?b=1&c=2>').html;
  includes('bare ampersand escaped', entity, 'A &amp; B');
  // `&` inside an attribute value is `&amp;` in conforming HTML, not a raw `&`.
  includes('autolink', entity, 'href="https://x.test/a?b=1&amp;c=2"');

  // CommonMark nests `***x***` as em-outside-strong; matching the spec matters
  // because GitHub renders the same markdown and the two must not disagree.
  const nested = render('***both*** and **bold with *inner* text**').html;
  includes('triple emphasis', nested, '<em><strong>both</strong></em>');
  includes('nested emphasis', nested, '<strong>bold with <em>inner</em> text</strong>');
}

describe('markdown: emphasis delimiter runs');
{
  // The case that broke a regex-based implementation: prose ending `*why***`,
  // where the closing run must split as em-then-strong. A wrong pairing emits
  // crossed tags (`<em>why</strong></em>`) — invalid HTML that browsers then
  // silently restructure, so it never shows up as a visible error.
  const prose = render('**capture *what* was built but lose *why*** — done').html;
  includes('run splits correctly', prose, '<strong>capture <em>what</em> was built but lose <em>why</em></strong>');
  excludes('no crossed close tags', prose, '</strong></em>');

  const outer = render('*outer **inner** outer*').html;
  includes('strong nested inside em', outer, '<em>outer <strong>inner</strong> outer</em>');

  const ruleOfThree = render('*foo**bar**baz*').html;
  includes('rule of three respected', ruleOfThree, '<em>foo<strong>bar</strong>baz</em>');

  const dunder = render('snake_case_names and __dunder__ and intra_word_underscore').html;
  includes('intraword underscore not emphasis', dunder, 'snake_case_names');
  includes('intraword underscore not emphasis (2)', dunder, 'intra_word_underscore');
  includes('dunder is strong', dunder, '<strong>dunder</strong>');

  const unclosed = render('**unclosed bold and * a lone star').html;
  includes('unclosed markers stay literal', unclosed, '**unclosed bold');
  excludes('no stray strong tag', unclosed, '<strong>');

  const spaced = render('a * b * c and 2 ** 3').html;
  excludes('whitespace-flanked markers are literal', spaced, '<em>');
}

describe('markdown: code-span delimiter runs');
{
  // Documentation *about* markdown routinely puts a fence inside a code span.
  // A closing delimiter must be a run of exactly the opening length, or every
  // later span in the paragraph pairs one delimiter out of phase.
  const fenceInSpan = render('Diagrams go in a ` ```mermaid ` fence, art as `![alt](assets/x.svg)`.').html;
  excludes('example image link did not become a live image', fenceInSpan, '<img');
  includes('fence code span closed correctly', fenceInSpan, '<code>```mermaid</code>');
  includes('following span still a code span', fenceInSpan, '<code>![alt](assets/x.svg)</code>');

  const doubled = render('Use ``code with ` tick`` here.').html;
  includes('double-backtick span holds a single tick', doubled, '<code>code with ` tick</code>');

  const unbalanced = render('An unpaired ` backtick stays literal.').html;
  includes('unpaired backtick left alone', unbalanced, '` backtick');

  const twoSpans = render('`first` then `second`').html;
  ok('adjacent spans pair independently', (twoSpans.match(/<code>/g) ?? []).length === 2, twoSpans);
}

describe('markdown: blocks');
{
  const { html, headings, title } = render(`# Title

## Section A

Text.

### Deep

- one
- two
  - nested

1. first
2. second

| a | b |
|---|--:|
| 1 | 2 |

---

> plain quote
`);
  ok('title from H1', title === 'Title');
  ok('headings collected', headings.length === 3, JSON.stringify(headings));
  includes('heading anchor', html, 'id="section-a"');
  includes('permalink', html, 'class="heading-anchor"');
  includes('nested list', html, '<ul>\n<li>nested</li>');
  includes('ordered list', html, '<ol>');
  includes('table right-align', html, 'style="text-align:right"');
  includes('table wrapper scrolls', html, 'class="table-wrap"');
  includes('hr', html, '<hr />');
  includes('blockquote', html, '<blockquote>');
  excludes('tight list not paragraph-wrapped', html, '<li><p>one</p></li>');
}

describe('markdown: lists');
{
  const mixed = render('- bullet one\n- bullet two\n\n1. ordered one\n2. ordered two\n').html;
  excludes('sibling ordered list does not loosen the bullet list', mixed, '<li><p>bullet one</p></li>');
  ok('both lists present', mixed.includes('<ul>') && mixed.includes('<ol>'));

  const loose = render('- one\n\n- two\n').html;
  includes('genuinely loose list wraps in p', loose, '<li><p>one</p></li>');

  const tasks = render('- [ ] todo\n- [x] done\n').html;
  includes('unchecked task', tasks, 'type="checkbox" disabled /');
  includes('checked task', tasks, 'type="checkbox" disabled checked');
  includes('task list class', tasks, 'class="task-list"');

  const start = render('5. five\n6. six\n').html;
  includes('ordered list start preserved', start, 'start="5"');
}

describe('markdown: call-outs');
{
  const term = render('> **Coherence**: holding scales in one view.\n> More detail.\n').html;
  includes('definition call-out', term, 'callout-term');
  includes('term label', term, '<span>Coherence</span>');
  includes('term body', term, 'holding scales in one view');

  for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
    const alert = render(`> [!${kind}]\n> Body text.\n`).html;
    includes(`alert ${kind}`, alert, `callout-${kind.toLowerCase()}`);
  }

  const plain = render('> just a quote\n').html;
  includes('plain quote stays a quote', plain, '<blockquote>');
  excludes('plain quote is not a call-out', plain, 'callout');
}

describe('markdown: code');
{
  const { html } = render('```js title="server.mjs"\nconst a = 1; // note\n```\n');
  includes('code caption', html, '<figcaption>server.mjs</figcaption>');
  includes('language class', html, 'class="language-js"');
  includes('copy button', html, 'data-copy');
  includes('keyword highlighted', html, 'tok-keyword');
  includes('comment highlighted', html, 'tok-comment');

  const plain = render('```\nno language\n```\n').html;
  includes('bare fence renders', plain, 'no language');

  const tilde = render('~~~python\nx = 1\n~~~\n').html;
  includes('tilde fence', tilde, 'language-python');

  const nestedFence = render('````markdown\n```js\ninner\n```\n````\n').html;
  includes('nested fence kept as content', nestedFence, '```js');
}

describe('markdown: flow container');
{
  const { html } = render([
    '::: flow One engine, two ends',
    '**Predict**: facts in, lines out.',
    '',
    '1. **facts.json**: Facts go in.',
    '2. **engine-b**: The engine computes ([`a.ts:1`](a.ts)).',
    '',
    '**Verify**',
    '',
    '1. **scan**: A scan arrives.',
    '2. **engine-b**: The same engine recomputes.',
    ':::',
    '',
  ].join('\n'));
  includes('flow figure', html, '<figure class="flow" data-flow>');
  includes('flow case name', html, '<p class="flow-case-name" data-flow-name>Predict</p>');
  includes('flow case lede', html, 'data-flow-lede>facts in, lines out.</p>');
  includes('flow step label', html, '<strong class="flow-label" data-flow-label>facts.json</strong>');
  includes('flow step text keeps links', html, '<a href="a.ts"><code>a.ts:1</code></a>');
  includes('flow title', html, 'data-flow-title>One engine, two ends</figcaption>');
  ok('two cases', (html.match(/data-flow-case/g) ?? []).length === 2);
  ok('four steps', (html.match(/data-flow-step/g) ?? []).length === 4);
}

describe('markdown: html and svg passthrough');
{
  const svg = render('<svg viewBox="0 0 10 10"><linearGradient id="g"/><circle r="2"/></svg>\n').html;
  includes('svg viewBox case preserved', svg, 'viewBox="0 0 10 10"');
  includes('svg child case preserved', svg, '<linearGradient');

  const evil = render('<div onclick="x()">text</div>\n\n<script>bad()</script>\n').html;
  excludes('event handler stripped', evil, 'onclick');
  excludes('script contents stripped', evil, 'bad()');
  includes('safe wrapper kept', evil, '<div>text</div>');

  const styled = render('<style>body{display:none}</style>\n\nprose\n').html;
  excludes('prose style block stripped', styled, 'display:none');

  const inlineHtml = render('A <kbd>Ctrl</kbd> plus <b>bold</b> inline.').html;
  includes('inline html kept', inlineHtml, '<kbd>Ctrl</kbd>');
}

describe('markdown: containers, footnotes, front matter');
{
  const container = render('::: columns\n### L\none\n\n### R\ntwo\n:::\n').html;
  includes('columns container', container, 'doc-columns');

  const figure = render('::: figure Pipeline overview\ncontent\n:::\n').html;
  includes('figure container', figure, 'doc-figure');
  includes('figure caption', figure, '<figcaption>Pipeline overview</figcaption>');

  const fn = render('Claim[^a] and another[^b].\n\n[^a]: First.\n[^b]: Second.\n').html;
  includes('footnote ref', fn, 'class="footnote-ref"');
  includes('footnote section', fn, 'role="doc-endnotes"');
  includes('footnote backlink', fn, 'class="footnote-back"');
  ok('footnotes numbered in order', fn.indexOf('>1</a>') < fn.indexOf('>2</a>'));

  const { meta, body } = parseFrontMatter('---\ntitle: T\ntags: [a, b]\nlist:\n  - x\n  - y\n---\nbody\n');
  ok('front matter scalar', meta.title === 'T');
  ok('front matter inline list', Array.isArray(meta.tags) && meta.tags.length === 2);
  ok('front matter block list', Array.isArray(meta.list) && meta.list[1] === 'y');
  ok('front matter stripped from body', body.trim() === 'body');

  const missing = render('Ref to [^nope] undefined.').html;
  includes('undefined footnote left literal', missing, '[^nope]');
}

describe('markdown: hygiene');
{
  const { html } = render('`<svg>` beside <svg viewBox="0 0 1 1"><circle/></svg> in one paragraph.\n');
  excludes('no sentinel leak', html, String.fromCharCode(0));
  excludes('no placeholder leak', html, 'comprehend:');
  includes('code span escaped', html, '<code>&lt;svg&gt;</code>');
  includes('live svg rendered', html, 'viewBox="0 0 1 1"');

  ok('slugify strips punctuation', slugify('D-014: The *big* decision!') === 'd-014-the-big-decision');
  const slug = createSlugger();
  ok('slugger dedupes', slug('Same') === 'same' && slug('Same') === 'same-1');
  ok('slugify handles non-latin', slugify('Übersicht — Café') === 'übersicht-café', slugify('Übersicht — Café'));
  ok('slugify never empty', slugify('!!!') === 'section');

  const crlf = render('# H\r\n\r\nText\r\n').html;
  excludes('CRLF normalised', crlf, '\r');
}

describe('hard-wrap lint');
{
  // Hard-wrapped prose renders correctly, so this check is the only thing that
  // can see it. It must be conservative: a false positive on a legitimate short
  // line would train the author to ignore the warning.
  const wrapped = findWrappedParagraphs(
    'This paragraph is deliberately hard-wrapped at roughly eighty columns which\nis exactly the habit that produces mid-sentence newlines in the source.\n',
  );
  ok('flags a hard-wrapped paragraph', wrapped.length === 1, JSON.stringify(wrapped));

  const single = findWrappedParagraphs(
    'This paragraph is one unbroken line however long it happens to run, which is the convention the authoring contract requires.\n',
  );
  ok('accepts a single-line paragraph', single.length === 0);

  ok('ignores list continuations', findWrappedParagraphs('- an item that continues\n  onto a continuation line\n- another\n').length === 0);
  ok('ignores tables', findWrappedParagraphs('| a longer column heading here | another column heading |\n|---|---|\n| cell | cell |\n').length === 0);
  ok(
    'ignores fenced code',
    findWrappedParagraphs('```js\nconst thisIsALongLineOfCodeThatDoesNotEndWithPunctuation = compute()\nconst next = 2;\n```\n').length === 0,
  );
  ok('ignores block-quotes', findWrappedParagraphs('> a quoted line long enough to look wrapped but quoted\n> and continued here\n').length === 0);
  ok('ignores headings', findWrappedParagraphs('# A heading long enough to pass the length threshold here\n\nBody.\n').length === 0);
  ok('ignores deliberate short lines', findWrappedParagraphs('Short line.\nAnother short line.\n').length === 0);
  ok(
    'ignores explicit hard breaks',
    findWrappedParagraphs('A line ending in two spaces to force a break in the output  \ncontinues here.\n').length === 0,
  );
  ok('front matter does not shift the reported line', findWrappedParagraphs('---\ntitle: T\n---\n\nOne unbroken paragraph line that is quite long indeed.\n').length === 0);
  ok('reports one hit per paragraph', findWrappedParagraphs(
    'A hard-wrapped paragraph broken across three separate lines here\nand continuing onto a second line of the same paragraph\nand a third line as well.\n',
  ).length === 1);
}

describe('anchors and staleness');
{
  // A page that cannot report its own drift is one you stop trusting after six
  // months. These four classes are the whole contract.
  const md = 'Entry is `src/thing.js:2` and also `lib/other.mjs:10`.\n\nNot an anchor: `plain-word` or 12:34 or `noext:3`.\n';
  const found = extractAnchors(md);
  ok('finds anchors in code spans', found.length === 2, JSON.stringify(found.map((f) => `${f.path}:${f.line}`)));
  includes('captures the path', found.map((f) => f.path).join(','), 'src/thing.js');
  ok('captures the line as a number', found[0].line === 2);
  includes('captures surrounding context', found[0].context, 'Entry is');
  ok('ignores a code span with no extension', !found.some((f) => f.path === 'noext'));
  ok('ignores a bare colon-number outside a span', !JSON.stringify(found).includes('"12"'));

  const dupes = extractAnchors('`a.js:1` again `a.js:1`');
  ok('deduplicates identical anchors', dupes.length === 1);

  const dir = await mkdtemp(join(tmpdir(), 'comprehend-anchor-'));
  try {
    await mkdir(join(dir, 'src'), { recursive: true });
    await writeFile(join(dir, 'src', 'thing.js'), 'alpha\nbeta\ngamma\n', 'utf8');
    const manifest = await buildManifest(
      [{ path: 'index.md', markdown: 'See `src/thing.js:2` and `src/absent.js:1`.\n' }],
      dir,
    );
    ok('manifest records both anchors', manifest.anchors.length === 2);
    const resolvedAnchor = manifest.anchors.find((a) => a.path === 'src/thing.js');
    ok('resolvable anchor gets a fingerprint', typeof resolvedAnchor.fingerprint === 'string');
    ok('unresolvable anchor records a null fingerprint', manifest.anchors.find((a) => a.path === 'src/absent.js').fingerprint === null);

    const clean = await resolveManifest({ anchors: [resolvedAnchor] }, dir);
    ok('an unchanged anchor is not stale', clean.stale.length === 0, JSON.stringify(clean.stale));

    await writeFile(join(dir, 'src', 'thing.js'), 'alpha\nBETA CHANGED\ngamma\n', 'utf8');
    const changed = await resolveManifest({ anchors: [resolvedAnchor] }, dir);
    ok('a changed line is stale', changed.stale.length === 1 && changed.stale[0].reason === 'the line changed', JSON.stringify(changed.stale));

    await writeFile(join(dir, 'src', 'thing.js'), 'alpha\n', 'utf8');
    const truncated = await resolveManifest({ anchors: [resolvedAnchor] }, dir);
    ok('a line past end of file is stale', /only 1 line$/.test(truncated.stale[0]?.reason ?? ''), truncated.stale[0]?.reason);

    await rm(join(dir, 'src', 'thing.js'));
    const gone = await resolveManifest({ anchors: [resolvedAnchor] }, dir);
    ok('a deleted file is stale', gone.stale[0]?.reason === 'file is gone', gone.stale[0]?.reason);

    const empty = await resolveManifest({ anchors: [] }, dir);
    ok('an empty manifest checks nothing and reports nothing', empty.checked === 0 && empty.stale.length === 0);

    // The CLI is what CI would gate on, so its exit codes are part of the contract.
    const runVerify = (args) =>
      new Promise((resolveExit) => {
        const child = spawn(process.execPath, [join(HERE, '..', 'comprehend-verify.mjs'), ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        child.stdout.on('data', (c) => { out += c; });
        child.stderr.on('data', (c) => { out += c; });
        child.on('close', (code) => resolveExit({ code, out }));
      });

    const manifestPath = join(dir, 'anchors.json');
    await writeFile(manifestPath, JSON.stringify({ version: 1, anchors: [resolvedAnchor] }), 'utf8');
    const staleRun = await runVerify([manifestPath, dir]);
    ok('cli exits non-zero on staleness', staleRun.code === 1, `exit ${staleRun.code}`);
    includes('cli names the stale claim', staleRun.out, 'src/thing.js:2');

    await writeFile(join(dir, 'empty.json'), JSON.stringify({ version: 1, anchors: [] }), 'utf8');
    const emptyRun = await runVerify([join(dir, 'empty.json'), dir]);
    ok('cli exits zero with no anchors', emptyRun.code === 0, `exit ${emptyRun.code}`);

    const usageRun = await runVerify([]);
    ok('cli exits 2 on a usage error', usageRun.code === 2, `exit ${usageRun.code}`);

    const badRun = await runVerify([join(dir, 'nope.json'), dir]);
    ok('cli exits 2 on an unreadable manifest', badRun.code === 2, `exit ${badRun.code}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- sanitiser

describe('sanitiser');
{
  ok('javascript: url dropped', !sanitizeHtml('<a href="javascript:alert(1)">x</a>').includes('javascript'));
  includes('relative url kept', sanitizeHtml('<a href="./a.md#b">x</a>'), 'href="./a.md#b"');
  includes('https url kept', sanitizeHtml('<a href="https://x.test">x</a>'), 'https://x.test');
  ok('iframe removed', sanitizeHtml('<iframe src="https://x.test"></iframe>') === '');
  ok('data:text/html dropped', !sanitizeHtml('<img src="data:text/html,<h1>x">').includes('data:'));
  includes('data:image kept', sanitizeHtml('<img src="data:image/png;base64,iVBORw0=">'), 'data:image/png');
  includes('svg style kept', sanitizeHtml('<svg><style>.a{fill:red}</style></svg>'), '.a{fill:red}');
  includes('comment preserved', sanitizeHtml('<!-- keep -->'), '<!-- keep -->');
  includes('svg prologue stripped', prepareInlineSvg('<?xml version="1.0"?><svg viewBox="0 0 2 2"/>'), '<svg viewBox="0 0 2 2"');
  excludes('svg doctype stripped', prepareInlineSvg('<!DOCTYPE svg><svg/>'), 'DOCTYPE');
  ok('no control bytes in output', [...sanitizeHtml('<a href=\'ok\'>x</a>')].every((ch) => ch.codePointAt(0) > 31));
}

// --------------------------------------------------------------- highlighter

describe('highlighter');
{
  excludes('js decrement is not a comment', highlight('let i=0;\ni--;\nx;', 'js'), 'tok-comment');
  includes('sql dash comment', highlight('select 1 -- why', 'sql'), 'tok-comment');
  includes('python hash comment', highlight('x = 1  # why', 'python'), 'tok-comment');
  includes('diff insertion', highlight('+added', 'diff'), 'tok-ins');
  includes('diff deletion', highlight('-removed', 'diff'), 'tok-del');
  includes('yaml key', highlight('name: comprehend', 'yaml'), 'tok-attr');
  includes('json key', highlight('{"a": 1}', 'json'), 'tok-attr');
  includes('markup tag', highlight('<div class="a">', 'html'), 'tok-tag');
  ok('alias resolution', normalizeLang('typescript') === 'ts' && normalizeLang('sh') === 'bash');
  ok('unknown language escapes only', highlight('a < b & c', 'nosuchlang').includes('a &lt; b &amp; c'));
  ok('highlighter escapes angle brackets', !highlight('const a = "<b>";', 'js').includes('"<b>"'));
}

// -------------------------------------------------------------------- theme

describe('theme');
{
  ok('css balanced braces', (THEME_CSS.match(/{/g) ?? []).length === (THEME_CSS.match(/}/g) ?? []).length);
  // Light is the default and dark is opt-in. These assertions exist because a
  // page authored as a light document rendered dark on a dark machine: the
  // client resolved 'auto' by removing the theme attribute, which handed the
  // decision to the operating system.
  ok('dark tokens apply once, on the attribute only', (THEME_CSS.match(/--bg: #14140f/g) ?? []).length === 1);
  includes('explicit dark selector', THEME_CSS, ':root[data-theme="dark"]');
  ok(
    'no preference query applies dark tokens',
    !/prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\):not/.test(THEME_CSS),
    'a machine preference must not darken a page',
  );
  ok(
    'no preference query switches diagram variants',
    !/prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\) \.diagram/.test(THEME_CSS),
  );
  ok('root advertises light only', /:root \{[\s\S]*?color-scheme: light;/.test(THEME_CSS));
  ok('dark selector advertises dark', /\[data-theme="dark"\] \{\s*color-scheme: dark;/.test(THEME_CSS));
  ok("'auto' resolves to light rather than deferring to the OS", /mode === 'dark' \? 'dark' : 'light'/.test(THEME_JS));
  ok('the theme attribute is never removed', !/removeAttribute\('data-theme'\)/.test(THEME_JS));
  includes('print styles', THEME_CSS, '@media print');
  includes('reduced motion respected', THEME_CSS, 'prefers-reduced-motion');
  includes('focus visible', THEME_CSS, ':focus-visible');
  ok('js has no syntax errors', (() => { try { new Function(THEME_JS); return true; } catch { return false; } })());
  includes('theme persisted', THEME_JS, 'localStorage');
  includes('theme change hook for diagrams', THEME_JS, 'onThemeChange');
}

describe('theme: palette is one source');
{
  // KTD4: the stylesheet, the client mermaid renderer and mmdc all draw from
  // PALETTE. If the CSS ramp and the export drift, diagrams stop matching the
  // page and it reads as a bug rather than a choice.
  const light = THEME_CSS.match(/:root \{([\s\S]*?)\n\}/)[1];
  for (const [name, token] of [['greenMid', '--green-mid'], ['green', '--green'], ['greenDeep', '--green-deep']]) {
    const inCss = light.match(new RegExp(token + ':\\s*(#[0-9a-fA-F]{6})'))?.[1];
    ok(`PALETTE stays in step with CSS for ${name}`, inCss === PALETTE[name], `export ${PALETTE[name]} vs css ${inCss}`);
  }
  ok('PALETTE page is white', PALETTE.page === '#ffffff');
}

describe('theme: WCAG contrast');
{
  // Claiming a palette is accessible and checking it are different things, and
  // only one of them survives a token being nudged for aesthetic reasons.
  const relativeLuminance = (hex) => {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
    const [r, g, b] = [0, 2, 4]
      .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const tokens = (block) =>
    Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map((m) => [m[1], m[2]]));

  const light = tokens(THEME_CSS.match(/:root \{([\s\S]*?)\n\}/)[1]);
  const dark = tokens(THEME_CSS.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1]);

  // AA is 4.5:1 for body text; 3:1 is the large-text/incidental threshold, used
  // only where the token is genuinely secondary (faint labels, punctuation).
  const pairs = [
    ['--ink', '--bg', 4.5], ['--ink', '--bg-raised', 4.5],
    ['--ink-muted', '--bg', 4.5], ['--ink-muted', '--bg-sunken', 4.5],
    ['--ink-faint', '--bg', 3], ['--ink-faint', '--bg-sunken', 3],
    ['--accent-ink', '--bg', 4.5], ['--accent-ink', '--accent-soft', 4.5],
    ['--note', '--note-bg', 4.5], ['--tip', '--tip-bg', 4.5],
    ['--important', '--important-bg', 4.5], ['--warning', '--warning-bg', 4.5],
    ['--caution', '--caution-bg', 4.5], ['--term', '--term-bg', 4.5],
    ['--syn-comment', '--bg-code', 4.5], ['--syn-string', '--bg-code', 4.5],
    ['--syn-keyword', '--bg-code', 4.5], ['--syn-number', '--bg-code', 4.5],
    ['--syn-function', '--bg-code', 4.5], ['--syn-type', '--bg-code', 4.5],
    ['--syn-punct', '--bg-code', 3],
  ];

  // The ramp is painted by layout rules that apply in BOTH themes — table
  // headers, code in cells, callout labels, nav. Asserting it against light
  // backgrounds only is precisely what let dark-green land on near-black at
  // 1.49:1: the assertion encoded the intent while the stylesheet contradicted
  // it, and nothing checked that the two agreed.
  const rampPairs = [
    ['--green-mid', '--bg', 3],
    ['--green', '--bg', 4.5],
    ['--green-deep', '--bg-raised', 4.5],
    ['--green-deep', '--bg-sunken', 4.5],
    ['--green-deep', '--accent-soft', 4.5],
  ];

  for (const [themeName, set] of [['light', light], ['dark', dark]]) {
    for (const [fg, bg, min] of pairs) {
      const fgHex = set[fg];
      const bgHex = set[bg];
      if (!fgHex || !bgHex) {
        ok(`${themeName} ${fg} on ${bg} defined`, false, `missing token`);
        continue;
      }
      const ratio = contrast(fgHex, bgHex);
      ok(
        `${themeName}: ${fg} on ${bg} meets ${min}:1`,
        ratio >= min,
        `${ratio.toFixed(2)}:1 — ${fgHex} on ${bgHex}`,
      );
    }

    for (const [fg, bg, min] of rampPairs) {
      // Falling back to the light value is deliberate: an unset dark token means
      // the light one is inherited, which is the defect, so the fallback makes
      // the test measure what the browser will actually paint.
      const fgHex = set[fg] ?? light[fg];
      const bgHex = set[bg] ?? light[bg];
      ok(`${themeName}: ${fg} defined`, Boolean(fgHex), `${fg} missing`);
      if (!fgHex || !bgHex) continue;
      const ratio = contrast(fgHex, bgHex);
      ok(`${themeName}: ${fg} on ${bg} meets ${min}:1`, ratio >= min, `${ratio.toFixed(2)}:1 — ${fgHex} on ${bgHex}`);
    }
  }
}

// --------------------------------------------------------------------- page

describe('page shell');
{
  const page = renderPage({
    title: 'Doc · Site',
    description: 'A description.',
    content: '<h1 id="h">Doc</h1><p>Body.</p>',
    headings: [
      { depth: 2, id: 'a', text: 'A' },
      { depth: 2, id: 'b', text: 'B' },
    ],
    navEntries: [
      { href: 'overview.html', title: 'Overview', group: '' },
      { href: 'architecture.html', title: 'Architecture', group: '' },
    ],
    current: 'overview.html',
    brand: 'Site',
    prev: null,
    next: { href: 'architecture.html', title: 'Architecture' },
  });
  includes('doctype', page, '<!doctype html>');
  includes('lang', page, 'lang="en-GB"');
  includes('viewport', page, 'name="viewport"');
  includes('description meta', page, 'content="A description."');
  includes('skip link', page, 'class="skip-link"');
  includes('main landmark', page, '<main class="doc-content"');
  includes('current page marked', page, 'href="overview.html" aria-current="page"');
  includes('outline rendered in the sidebar', page, 'class="nav-sublist nav-outline"');
  excludes('no second section list beside a sidebar', page, 'class="toc"');
  includes('next link', page, 'rel="next"');
  includes('theme toggle', page, 'data-theme-toggle');
  includes('css inlined by default', page, '--measure:');
  includes('lightbox present', page, 'dialog class="lightbox"');
  includes('content sits in the book', page, '<div class="book" data-book>');
  includes('book pager present', page, 'data-book-next');
  includes('reading layout toggle present', page, 'data-view-toggle');

  const single = renderPage({ title: 'T', content: '<p>x</p>', headings: [] });
  includes('nav off without entries', single, 'data-nav="off"');
  includes('toc off with one heading', single, 'data-toc="off"');

  const external = renderPage({ title: 'T', content: '<p>x</p>', assetHref: 'styles.css', scriptHref: 'app.js' });
  includes('external stylesheet', external, 'href="styles.css"');
  excludes('css not inlined when external', external, '--measure:');
}

// ------------------------------------------------------------------ mermaid

describe('mermaid');
{
  const collector = createMermaidCollector();
  const placeholder = collector.render('graph TD\n A-->B', { title: 'Flow' });
  ok('collector returns placeholder', /^<!--COMPREHEND-MERMAID:0-->$/.test(placeholder), placeholder);
  ok('collector stores block', collector.blocks.length === 1);
  ok('placeholder pattern matches', new RegExp(mermaidPlaceholderPattern.source).test(placeholder));

  const codeMode = await renderMermaidBlocks(collector.blocks, { mode: 'code', warnings: [] });
  includes('code mode shows source', codeMode.htmls[0], 'graph TD');
  includes('code mode captions', codeMode.htmls[0], 'Flow');
  ok('code mode renders nothing live', codeMode.rendered === 0);

  const jsMode = await renderMermaidBlocks(collector.blocks, { mode: 'js', warnings: [] });
  includes('js mode emits mermaid node', jsMode.htmls[0], 'class="mermaid" data-mermaid-index="0"');
  includes('js mode keeps source in dom', jsMode.htmls[0], 'mermaid-src');
  includes('js mode loads mermaid', jsMode.bodyScript, 'mermaid');
  includes('js mode re-renders on theme change', jsMode.bodyScript, 'onThemeChange');
  includes('js mode uses strict security', jsMode.bodyScript, "securityLevel: 'strict'");

  // Diagrams draw from the shared ramp, not mermaid's stock palette. Mermaid
  // bakes colour into the SVG it emits, so this cannot be left to CSS.
  includes('js mode carries theme variables', jsMode.bodyScript, 'LIGHT_VARS');
  includes('js mode uses the base theme in both themes', jsMode.bodyScript, "theme: 'base'");
  includes('js mode paints borders with the ramp', jsMode.bodyScript, PALETTE.green);
  includes('js mode paints edges with the ramp', jsMode.bodyScript, PALETTE.greenMid);
  ok(
    'mermaid variables come from the palette, not literals',
    MERMAID_LIGHT_VARIABLES.primaryBorderColor === PALETTE.green &&
      MERMAID_LIGHT_VARIABLES.lineColor === PALETTE.greenMid &&
      MERMAID_LIGHT_VARIABLES.primaryTextColor === PALETTE.greenDeep,
  );
  ok(
    'dark takes the dark ramp, not the light one',
    /themeVariables: isDark\(\) \? DARK_VARS : LIGHT_VARS/.test(jsMode.bodyScript),
    'a light ramp on a dark page looks wrong, but so does mermaid\'s own dark theme: its mid-grey-derived clusters and edge-label chips float on a near-black page',
  );
  includes('js mode carries the dark ramp too', jsMode.bodyScript, 'DARK_VARS');
  ok(
    'dark mermaid variables come from the dark palette',
    MERMAID_DARK_VARIABLES.primaryBorderColor === DARK_PALETTE.green &&
      MERMAID_DARK_VARIABLES.lineColor === DARK_PALETTE.greenMid &&
      MERMAID_DARK_VARIABLES.edgeLabelBackground === DARK_PALETTE.raised &&
      MERMAID_DARK_VARIABLES.clusterBkg === DARK_PALETTE.surface,
  );

  const empty = await renderMermaidBlocks([], { mode: 'js', warnings: [] });
  ok('no blocks means no script', empty.bodyScript === '' && empty.htmls.length === 0);

  const offline = await resolveMermaidMode({ mode: 'js', network: false, vendorFile: join(HERE, 'nope.js') });
  ok('offline js without vendor falls back to code', offline.mode === 'code', offline.mode);
  ok('fallback warns', offline.warnings.length > 0);

  const forced = await resolveMermaidMode({ mode: 'code', network: true });
  ok('explicit code mode respected', forced.mode === 'code' && forced.warnings.length === 0);
}

// ------------------------------------------------------------- voice source

// The groups below check the repository's own invariants, so they are skipped
// when the suite runs from an installed copy (install.sh puts the renderer under
// ~/.claude/comprehend, without the repo around it). Skipping beats failing: an
// installed renderer is not broken merely for lacking a CLAUDE.md.
const repoFile = async (relative) => readFile(join(ROOT, relative), 'utf8').catch(() => null);
const inRepo = (await repoFile('CLAUDE.md')) !== null && (await repoFile('.claude/output-styles/coherent-architect.md')) !== null;
let skipped = 0;

describe('voice single source of truth');
if (!inRepo) {
  skipped += 1;
} else {
  const canonical = await repoFile('shared/voice/coherent-architect.md');
  const style = await repoFile('.claude/output-styles/coherent-architect.md');
  const extract = (text) => text?.match(/<!-- voice:begin -->\n([\s\S]*?)\n<!-- voice:end -->/)?.[1] ?? null;
  const a = extract(canonical);
  const b = extract(style);
  ok('canonical voice block present', Boolean(a));
  ok('output style voice block present', Boolean(b));
  ok('voice blocks identical', a === b, 'shared/voice/coherent-architect.md and .claude/output-styles/coherent-architect.md have drifted');
  includes('output style has frontmatter name', style, 'name: Coherent Architect');

  // A third copy lives in the user's ~/.claude/CLAUDE.md when the voice is applied
  // globally. It is machine-specific, so this checks it only when present — absent
  // on CI, which is correct, and drift-catching on a machine that has it.
  const globalMemory = await readFile(join(process.env.HOME ?? '', '.claude', 'CLAUDE.md'), 'utf8').catch(() => null);
  if (globalMemory?.includes('<!-- voice:begin -->')) {
    ok(
      'global CLAUDE.md voice matches the canonical block',
      extract(globalMemory) === a,
      'the globally-applied voice has drifted from shared/voice/coherent-architect.md',
    );
  }
  includes('claude.md imports the voice', await repoFile('CLAUDE.md'), '@shared/voice/coherent-architect.md');
}

describe('comprehend skill contract');
if (!inRepo) {
  skipped += 1;
} else {
  // The page's shape and its research coverage live in prose, so prose is where
  // they have to be asserted. Without this, a future edit can quietly drop a
  // source or a section and nothing fails.
  const skill = (await repoFile('skills/comprehend/SKILL.md')) ?? '';

  for (const source of ['review thread', '.lattice', 'ADR', 'Commit and merge history', 'CI configuration', 'Tests']) {
    ok(`research covers ${source}`, skill.includes(source), 'a dropped source narrows coverage silently');
  }
  ok('depth is reported', /Report the choice|state the depth/i.test(skill));
  ok('absent sources are reported', /Absence is a finding/i.test(skill));
  ok('research is orchestrated from the command', /Orchestrate the research from here/i.test(skill));

  for (const section of [
    'The one-paragraph answer',
    'The shape',
    'One flow, end to end',
    'The map',
    'Where to make a first change',
  ]) {
    ok(`required section: ${section}`, skill.includes(section));
  }
  for (const section of ['What it deliberately is not', 'What it guarantees', 'What to watch out for']) {
    ok(`conditional section: ${section}`, skill.includes(section));
  }
  ok('omission is silent', /Omission is silent/i.test(skill), 'a page must not announce a section it skipped');
  ok('constant altitude is stated', /one consistent altitude|constant altitude/i.test(skill));
  ok('the word budget is a budget, not a target', /budget, not a target/i.test(skill));
  ok('claims are anchored', /Anchor every substantive claim/i.test(skill));
  ok('the overlay technique is specified', /overlay a second use case/i.test(skill));
  ok('no invented strings', /Nothing on the page is a string you chose/i.test(skill));
  ok('hard-wrapping is forbidden', /Never hard-wrap prose/i.test(skill));
  ok('verify mode writes nothing', /write nothing/i.test(skill));
  ok('appendices are conditional', /absent without comment/i.test(skill));
  excludes('no stale five-document language', skill, 'backlog-and-drift.md');
  excludes('no stale okrs argument', skill, 'okrs <path>');
}

describe('british english');
if (!inRepo) {
  skipped += 1;
} else {
  // Every markdown file in the project, rather than a hand-kept list — a list is
  // exactly the thing that goes stale the moment someone adds a document.
  // Identifiers that must match a platform or API spelling are allowed through.
  const banned = /\b(analyz\w*|organiz\w*|recogniz\w*|behavior\w*|artifact\w*|customiz\w*|summariz\w*|prioritiz\w*|visualiz\w*|centraliz\w*|color(?!-scheme|:)\w*|licenses)\b/gi;
  // Platform and external-contract spellings are exempt: we do not own them.
  // artifact_contract / artifact_readiness are required field names in the
  // ce-unified-plan schema, so renaming them would break the contract.
  const allowed = /normalizeLang|sanitize|prefers-color-scheme|color-scheme|currentColor|accent-color|artifact_contract|artifact_readiness|product_contract_source/;

  const markdownFiles = [];
  const sweep = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      // ideolect is vendored, non-owned content slated for eviction (plan U8) —
      // its prose and third-party package licenses are not ours to govern.
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'html' || entry.name === 'ideolect') continue;
      const full = join(dir, entry.name);
      // docs/plans is written by the compound-engineering skill in its own
      // domain vocabulary ("artifact"), not the project's authored voice.
      if (relative(ROOT, full) === 'docs/plans') continue;
      if (entry.isDirectory()) await sweep(full);
      else if (entry.name.endsWith('.md')) markdownFiles.push(full);
    }
  };
  await sweep(ROOT);
  ok('spelling sweep found the project markdown', markdownFiles.length >= 6, `found ${markdownFiles.length}`);

  for (const file of markdownFiles) {
    const text = await readFile(file, 'utf8');
    const hits = [...text.matchAll(banned)]
      .filter((match) => {
        const window = text.slice(Math.max(0, match.index - 24), match.index + match[0].length + 24);
        if (allowed.test(window)) return false;
        // A backticked word is code, so it carries the platform's spelling, not
        // ours — `color`, `normalize`, `--syn-color` and friends are exempt.
        if (text[match.index - 1] === '`') return false;
        return !/\bCSS\b|\bHTML\b/.test(window);
      })
      .map((match) => match[0]);
    ok(`${relative(ROOT, file)} uses British spellings`, hits.length === 0, `found: ${[...new Set(hits)].join(', ')}`);
  }
}

// ----------------------------------------------------- isolation/completeness

describe('plugin is self-contained');
if (!inRepo) {
  skipped += 1;
} else {
  // "It works on my machine" is the failure mode this group exists to prevent:
  // a plugin that quietly depends on a package, a global binary, or a path that
  // only exists in the author's checkout.
  for (const required of [
    '.claude-plugin/plugin.json',
    '.claude-plugin/marketplace.json',
    'shared/voice/coherent-architect.md',
    'docs/authoring-contract.md',
    'docs/renderer-showcase.md',
    'skills/comprehend/SKILL.md',
    'renderer/comprehend-render.mjs',
    'renderer/README.md',
    'renderer/test/run.mjs',
    'renderer/vendor/README.md',
    'install.sh',
  ]) {
    ok(`ships ${required}`, (await repoFile(required)) !== null);
  }

  // The retired command must be gone from disk, not merely unlisted: a stale
  // skill directory would still be discovered by a plugin loader that globs.
  ok('render-docs skill is gone from disk', (await repoFile('skills/render-docs/SKILL.md')) === null);
  ok('design-doc skill is gone from disk', (await repoFile('skills/design-doc/SKILL.md')) === null);

  // Zero runtime dependencies: every import must be node: builtin or relative.
  const sources = ['renderer/comprehend-render.mjs', 'renderer/test/run.mjs',
    ...['markdown', 'highlight', 'sanitize', 'mermaid', 'theme', 'page'].map((m) => `renderer/lib/${m}.mjs`)];
  for (const source of sources) {
    const text = await repoFile(source);
    const specifiers = [...(text ?? '').matchAll(/^\s*import\s[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    const external = specifiers.filter((s) => !s.startsWith('node:') && !s.startsWith('.'));
    ok(`${source} has no external imports`, external.length === 0, `found: ${external.join(', ')}`);
    ok(`${source} is pure ESM`, !/\brequire\s*\(/.test(text ?? ''), 'CommonJS loader call in an ESM module');
  }

  // No machine-specific paths baked into anything that ships.
  for (const source of [...sources, 'install.sh', 'skills/comprehend/SKILL.md']) {
    const text = (await repoFile(source)) ?? '';
    ok(`${source} has no absolute home paths`, !/\/Users\/|\/home\/[a-z]/.test(text));
  }

  // The manifests must agree with what is actually on disk.
  const plugin = JSON.parse((await repoFile('.claude-plugin/plugin.json')) ?? '{}');
  const marketplace = JSON.parse((await repoFile('.claude-plugin/marketplace.json')) ?? '{}');
  ok('plugin.json declares a version', /^\d+\.\d+\.\d+$/.test(plugin.version ?? ''), plugin.version);
  ok('plugin.json points at the skills directory', plugin.skills === './skills/', plugin.skills);
  const declared = marketplace.plugins?.[0]?.skills ?? [];
  const expectedSkills = ['./skills/comprehend'];
  ok(
    'marketplace lists the shipped skill',
    declared.length === expectedSkills.length && expectedSkills.every((s) => declared.includes(s)),
    declared.join(', '),
  );
  for (const entry of declared) {
    ok(`marketplace entry ${entry} exists`, (await repoFile(join(entry, 'SKILL.md').replace(/^\.\//, ''))) !== null);
  }

  // Skill frontmatter must be present and name the skill correctly.
  for (const [dir, expected] of [['comprehend', 'comprehend']]) {
    const text = (await repoFile(`skills/${dir}/SKILL.md`)) ?? '';
    const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    ok(`${dir} declares name: ${expected}`, new RegExp(`^name:\\s*${expected}\\s*$`, 'm').test(front));
    ok(`${dir} declares a description`, /^description:\s*\S/m.test(front));
    ok(`${dir} declares allowed-tools`, /^allowed-tools:\s*\S/m.test(front));
    // Payload references must use the resolved root, not a bare relative path
    // that only works from the author's working directory.
    ok(`${dir} resolves its payload root`, text.includes('COMPREHEND_ROOT'), 'no payload resolution block');
    ok(`${dir} honours CLAUDE_CONFIG_DIR`, text.includes('CLAUDE_CONFIG_DIR'), 'ignores a custom config dir');

    // zsh aborts on an unmatched glob where bash leaves it literal, so a
    // resolver built from globs dies before it can find anything. Scope this
    // check to the executable block: the prose deliberately quotes the broken
    // form as a counter-example, and must not be mistaken for the real thing.
    const resolver = text.match(/```sh\n([\s\S]*?COMPREHEND_ROOT=\$\([\s\S]*?)```/)?.[1] ?? '';
    ok(`${dir} has an executable resolver block`, resolver.length > 0, 'no ```sh resolver found');
    ok(`${dir} resolver has no unmatched-glob hazard`, !/plugins"?\/\*/.test(resolver), 'glob inside the resolver block');
    ok(`${dir} resolver uses find`, /find\s+"\$\{CLAUDE_CONFIG_DIR/.test(resolver), 'expected a find-based resolver');
    ok(`${dir} resolver is space-safe`, resolver.includes('IFS= read -r'), 'unquoted read in resolver');
  }
}

// --------------------------------------------------------- end-to-end build

describe('end-to-end site build');
{
  const dir = await mkdtemp(join(tmpdir(), 'comprehend-test-'));
  try {
    await mkdir(join(dir, 'src', 'assets'), { recursive: true });
    await writeFile(
      join(dir, 'src', 'overview.md'),
      '---\ntitle: Overview\ndescription: The narrative.\n---\n\n# Overview\n\nSee [architecture](./architecture.md#components).\n\n![Bridge](./assets/bridge.svg)\n\n> **Term**: a definition.\n',
      'utf8',
    );
    await writeFile(
      join(dir, 'src', 'architecture.md'),
      '# Architecture\n\n## Components\n\n```mermaid title="Pipeline"\ngraph TD\n  A["Parse (md)"] --> B[Render]\n```\n\n## Detail\n\nSee `lib/markdown.mjs:1`.\n',
      'utf8',
    );
    await writeFile(
      join(dir, 'src', 'assets', 'bridge.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="4" fill="currentColor"/></svg>',
      'utf8',
    );

    const run = (args) =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [RENDERER, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (c) => { stdout += c; });
        child.stderr.on('data', (c) => { stderr += c; });
        child.on('close', (code) => resolve({ code, stdout, stderr }));
      });

    const result = await run([join(dir, 'src'), '--out', join(dir, 'out'), '--mermaid', 'code', '--title', 'Test docs', '--quiet']);
    ok('cli exits cleanly', result.code === 0, result.stderr);

    const overview = await readFile(join(dir, 'out', 'overview.html'), 'utf8');
    const architecture = await readFile(join(dir, 'out', 'architecture.html'), 'utf8');
    const index = await readFile(join(dir, 'out', 'index.html'), 'utf8');

    includes('md link rewritten to html', overview, 'architecture.html#components');
    includes('referenced svg inlined', overview, 'circle r="4"');
    includes('svg given accessible label', overview, 'aria-label="Bridge"');
    includes('front matter title used', overview, '<title>Overview · Test docs</title>');
    includes('call-out rendered', overview, 'callout-term');
    includes('nav lists both docs', overview, 'architecture.html');
    excludes('no placeholder survived', architecture, 'COMPREHEND-MERMAID');
    includes('diagram figure', architecture, 'class="diagram"');
    includes('diagram caption', architecture, 'Pipeline');
    includes('index points at first doc', index, 'overview.html');
    ok('overview ordered before architecture', overview.indexOf('overview.html') < overview.indexOf('architecture.html'));

    const single = await run([join(dir, 'src'), '--out', join(dir, 'single'), '--single-file', '--mermaid', 'code', '--quiet']);
    ok('single-file build exits cleanly', single.code === 0, single.stderr);
    const bundle = await readFile(join(dir, 'single', 'index.html'), 'utf8');
    includes('bundle contains both documents', bundle, 'Architecture');
    includes('bundle uses in-page anchors', bundle, 'href="#doc-architecture"');
    ok('bundle is self-contained', !bundle.includes('href="styles.css"'));

    const external = await run([join(dir, 'src'), '--out', join(dir, 'ext'), '--external-assets', '--mermaid', 'code', '--quiet']);
    ok('external-assets build exits cleanly', external.code === 0, external.stderr);
    const extPage = await readFile(join(dir, 'ext', 'overview.html'), 'utf8');
    includes('external stylesheet linked', extPage, 'href="styles.css"');
    ok('stylesheet written', (await readFile(join(dir, 'ext', 'styles.css'), 'utf8')).includes('--measure'));

    // Nothing on a generated page may be a string the tool chose. The old
    // fallback appended " docs" to a directory name and fell back to the word
    // "Documentation" — inventions that read as real because they sit where a
    // real name belongs.
    await mkdir(join(dir, 'named'), { recursive: true });
    await writeFile(join(dir, 'named', 'package.json'), '{"name":"acme-widgets"}', 'utf8');
    await writeFile(join(dir, 'named', 'a.md'), '# Doc\n\nBody.\n', 'utf8');
    const named = await run([join(dir, 'named'), '--out', join(dir, 'named-out'), '--mermaid', 'code', '--quiet']);
    ok('manifest-named build exits cleanly', named.code === 0, named.stderr);
    const namedPage = await readFile(join(dir, 'named-out', 'a.html'), 'utf8');
    includes('name derived from the package manifest', namedPage, 'acme-widgets');

    await mkdir(join(dir, 'bare'), { recursive: true });
    await writeFile(join(dir, 'bare', 'a.md'), '# Just A Doc\n\nBody.\n', 'utf8');
    const bare = await run([join(dir, 'bare'), '--out', join(dir, 'bare-out'), '--mermaid', 'code', '--quiet']);
    ok('bare build exits cleanly', bare.code === 0, bare.stderr);
    const barePage = await readFile(join(dir, 'bare-out', 'a.html'), 'utf8');
    excludes('no invented " docs" suffix', barePage, ' docs<');
    excludes('no invented "Documentation" fallback', barePage, '>Documentation<');
    includes('falls back to the document\'s own title', barePage, 'Just A Doc');

    // The word budget is reported, never enforced (KTD6): truncation would cut
    // mid-argument, which is worse than a long page.
    const counted = await run([join(dir, 'named'), '--out', join(dir, 'counted'), '--mermaid', 'code']);
    includes('render reports a word count', counted.stdout, 'words:');

    // Structural validity, checked on real project documents rather than
    // fixtures — this is the check that caught crossed emphasis tags, which no
    // string assertion had noticed because browsers silently repair them.
    const realDocs = await run([join(ROOT, 'docs'), '--out', join(dir, 'real'), '--mermaid', 'code', '--quiet']);
    ok('project docs render cleanly', realDocs.code === 0, realDocs.stderr);
    for (const file of ['index.html', 'authoring-contract.html']) {
      const html = await readFile(join(dir, 'real', file), 'utf8').catch(() => null);
      if (html == null) continue;
      const problem = findUnbalancedTag(html);
      ok(`${file} is structurally balanced`, problem === null, problem ?? '');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------- report

const total = passed + failures.length;
const note = skipped ? ` (${skipped} repository-only group${skipped === 1 ? '' : 's'} skipped — not running from the repo)` : '';
if (failures.length) {
  process.stderr.write(`\n${failures.length} of ${total} checks failed${note}:\n\n`);
  for (const failure of failures) process.stderr.write(`  ✗ ${failure}\n`);
  process.stderr.write('\n');
  process.exit(1);
}
process.stdout.write(`\n✓ ${total} checks passed${note}\n`);
