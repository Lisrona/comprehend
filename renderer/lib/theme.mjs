/**
 * The visual system for rendered documentation.
 *
 * Three commitments shape it:
 *
 * - **One rhythm.** Body copy fills its column and all vertical space is a
 *   multiple of a single step, so a page of prose, diagrams, tables and code
 *   still scans as one document.
 * - **Light is the default; dark is opt-in.** Colour is defined once as tokens
 *   and inverted wholesale, but dark applies only on an explicit
 *   `data-theme="dark"`, never from a machine preference — a page authored as a
 *   light document must not arrive dark because of someone's system setting.
 *   Every pair is contrast-checked against WCAG AA in both themes, because a
 *   token used by a rule that applies in both must be legible in both.
 * - **Typographic scaffolding over decoration.** Call-outs, captions, anchors
 *   and the TOC exist to let a reader re-enter the document at any point — the
 *   layered-information principle made structural rather than ornamental.
 */

/**
 * The diagram and accent palette, exported so the stylesheet, the client-side
 * mermaid renderer, and `mmdc` all draw from one source. A ramp duplicated
 * across three consumers drifts, and a diagram whose green disagrees with the
 * page's green looks like a bug rather than a choice.
 *
 * Each step meets WCAG AA against the surface it sits on; the contrast group in
 * the test suite asserts it rather than trusting this comment.
 */
export const PALETTE = {
  ink: '#171717',
  page: '#ffffff',
  // The surface a diagram figure actually sits on (`--bg-raised`), which is
  // what an edge-label chip must match to disappear into its own panel.
  raised: '#ffffff',
  surface: '#f7f8f7',
  line: '#e8e9e6',
  lineStrong: '#d3d6d0',
  greenMid: '#1f7a4d',
  green: '#15603a',
  greenDeep: '#0d4227',
  greenWash: '#eef6f1',
};

/**
 * The dark counterpart of PALETTE, in the same shape, so anything that needs
 * theme colours as *values* rather than CSS variables (mermaid bakes colours
 * into the SVG it emits, so it cannot use `var()`) has one ramp per theme.
 *
 * On a dark surface the emphasis order flips: `greenDeep` is the lightest step.
 */
export const DARK_PALETTE = {
  ink: '#ecece4',
  page: '#14140f',
  raised: '#1c1c17',
  surface: '#1c1c17',
  line: '#2e2e26',
  lineStrong: '#45453a',
  greenMid: '#6fc79b',
  green: '#8fd0aa',
  greenDeep: '#a3dcb9',
  greenWash: '#16251d',
};

/**
 * Dark-theme tokens live in one place and are interpolated into both the
 * explicit `[data-theme="dark"]` selector and the `prefers-color-scheme` query.
 * Writing them twice by hand is how a dark theme quietly drifts out of sync
 * with its light counterpart. The values DARK_PALETTE also holds are
 * interpolated from it for the same reason.
 */
const DARK_TOKENS = String.raw`
  --bg: ${DARK_PALETTE.page};
  --bg-raised: ${DARK_PALETTE.surface};
  --bg-sunken: #101009;
  --bg-code: #1a1a15;
  --ink: ${DARK_PALETTE.ink};
  --ink-muted: #b0b0a4;
  --ink-faint: #85857a;
  --line: ${DARK_PALETTE.line};
  --line-strong: ${DARK_PALETTE.lineStrong};
  --accent: #79b8dd;
  --accent-soft: #17242c;
  --accent-ink: #a9d3ec;
  --shadow: 0 1px 2px rgb(0 0 0 / 0.4), 0 10px 30px -14px rgb(0 0 0 / 0.7);

  --note: #79b8dd;      --note-bg: #16232b;
  --tip: #6fc79b;       --tip-bg: #14251d;
  --important: #b39ce6; --important-bg: #1f1b2b;
  --warning: #dfae62;   --warning-bg: #251d10;
  --caution: #e88b86;   --caution-bg: #2a1614;
  --term: #c9c9bd;      --term-bg: #1e1e18;

  /*
   * The ramp inverted for dark. It has to be defined here, not inherited: the
   * layout rules that paint it — table headers, code in cells, callout labels,
   * nav — apply in both themes, so without these the light dark-green landed on
   * near-black at 1.49:1 and table headers became unreadable.
   *
   * On a dark surface the emphasis order flips: "deep" is the *lightest* step,
   * because that is what reads as emphatic against black.
   */
  --green-mid: ${DARK_PALETTE.greenMid};
  --green: ${DARK_PALETTE.green};
  --green-deep: ${DARK_PALETTE.greenDeep};

  --syn-comment: #8d8d80;
  --syn-string: #8fd0aa;
  --syn-keyword: #e79ac8;
  --syn-number: #e0b276;
  --syn-function: #85c4e8;
  --syn-type: #bfa6ee;
  --syn-attr: #85c4e8;
  --syn-tag: #e79ac8;
  --syn-meta: #b0b0a4;
  --syn-punct: #7e7e72;
  --syn-ins: #8fd0aa;
  --syn-del: #e88b86;
`;

export const THEME_CSS = String.raw`
:root {
  color-scheme: light;

  --font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-serif: Charter, "Iowan Old Style", "Source Serif 4", Georgia, Cambria, "Times New Roman", serif;
  --font-mono: ui-monospace, "SF Mono", "JetBrains Mono", "Cascadia Code", Menlo, Consolas, monospace;
  --font-body: var(--font-sans);

  /* A restrained scale, roughly 1.15 per step. Headings in a reference page
     are signposts, not display type: the largest is twice the body, and the
     section heading is close enough to the text it introduces to read as part
     of it. The earlier scale topped out near three times the body, which made
     every section heading wrap and shout. */
  --text-xs: 0.75rem;
  --text-sm: 0.8125rem;
  --text-base: 1.0625rem;
  --text-lg: 1.125rem;
  --text-xl: 1.1875rem;
  --text-2xl: 1.4375rem;
  --text-3xl: clamp(1.75rem, 1.6rem + 0.6vw, 2rem);

  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.5rem;
  --space-6: 2rem;
  --space-7: 3rem;
  --space-8: 4.5rem;

  /* Prose runs to roughly ninety-five characters: wide enough that a page of
     dense technical text does not feel like a newspaper column, short enough
     that the eye still finds the next line. Diagrams and tables are not prose
     and take the wider measure. Both start at the same left edge, beside the
     outline, so the page has one strong vertical line and no empty band
     between the navigation and the text. */
  --measure: 52rem;
  --measure-wide: 72rem;
  --radius: 10px;
  --radius-sm: 6px;
  --rule: 1px;

  --sidebar-w: 17rem;
  --toc-w: 15rem;

  /* Light theme — the default. White page, one green ramp, ink near black. */
  --bg: #ffffff;
  --bg-raised: #ffffff;
  --bg-sunken: #f7f8f7;
  --bg-code: #f4f6f4;
  --ink: #171717;
  --ink-muted: #52564f;
  --ink-faint: #767a72;
  --line: #e8e9e6;
  --line-strong: #d3d6d0;

  /* The ramp: mid for edges and markers, green for text and rules, deep for
     emphasis. Kept in step with PALETTE above. */
  --green-mid: #1f7a4d;
  --green: #15603a;
  --green-deep: #0d4227;
  --accent: #15603a;
  --accent-soft: #eef6f1;
  --accent-ink: #0d4227;
  --shadow: 0 1px 2px rgb(23 23 23 / 0.04), 0 12px 28px -20px rgb(23 23 23 / 0.14);

  --note: #15603a;      --note-bg: #eef6f1;
  --tip: #1f7a4d;       --tip-bg: #f0f7f3;
  --important: #15603a; --important-bg: #eef6f1;
  --warning: #8a4300;   --warning-bg: #fbf4e8;
  --caution: #9b2c2c;   --caution-bg: #fbeceb;
  --term: #0d4227;      --term-bg: #f7faf8;

  /* Code tokens are separated by value as well as hue: the previous set was
     legible but uniformly mid-toned, which read as flat. Comments stay quieter
     on purpose — they should recede. */
  --syn-comment: #5d615c;
  --syn-string: #04603a;
  --syn-keyword: #a10a5c;
  --syn-number: #8a4300;
  --syn-function: #07508f;
  --syn-type: #5a25a8;
  --syn-attr: #07508f;
  --syn-tag: #a10a5c;
  --syn-meta: #3f433e;
  --syn-punct: #6b6f68;
  --syn-ins: #04603a;
  --syn-del: #9b2c2c;
}

:root[data-theme="dark"] {
  color-scheme: dark;${DARK_TOKENS}}


*, *::before, *::after { box-sizing: border-box; }

html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }

body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-body);
  font-size: var(--text-base);
  line-height: 1.7;
  font-kerning: normal;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

body[data-font="serif"] { --font-body: var(--font-serif); }

::selection { background: var(--accent-soft); color: var(--accent-ink); }

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: var(--space-2);
  z-index: 100;
  padding: var(--space-2) var(--space-4);
  background: var(--bg-raised);
  border: var(--rule) solid var(--line-strong);
  border-radius: var(--radius-sm);
}
.skip-link:focus { left: var(--space-4); }

/* ---------------------------------------------------------------- layout */

.doc-shell {
  display: grid;
  grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
  align-items: start;
  max-width: 100rem;
  margin: 0 auto;
}

.doc-shell[data-nav="off"] { grid-template-columns: minmax(0, 1fr); }

.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  padding: var(--space-6) var(--space-4) var(--space-6) var(--space-5);
  border-right: var(--rule) solid var(--line);
  background: var(--bg-sunken);
  font-size: var(--text-sm);
}

.brand {
  display: block;
  font-weight: 650;
  font-size: var(--text-base);
  letter-spacing: -0.01em;
  color: var(--ink);
  text-decoration: none;
  margin-bottom: var(--space-1);
}
.brand-sub { color: var(--ink-faint); font-size: var(--text-xs); margin: 0 0 var(--space-5); }

.nav-filter {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-4);
  font: inherit;
  font-size: var(--text-sm);
  color: var(--ink);
  background: var(--bg-raised);
  border: var(--rule) solid var(--line-strong);
  border-radius: var(--radius-sm);
}
.nav-filter::placeholder { color: var(--ink-faint); }

.nav-list, .nav-sublist { list-style: none; margin: 0; padding: 0; }
.nav-list > li { margin-bottom: var(--space-1); }
.nav-list a {
  display: block;
  padding: var(--space-1) var(--space-2);
  margin-left: calc(-1 * var(--space-2));
  color: var(--ink-muted);
  text-decoration: none;
  border-radius: var(--radius-sm);
  border-left: 2px solid transparent;
}
.nav-list a:hover { background: var(--bg-raised); color: var(--ink); }
.nav-list a[aria-current="page"] {
  color: var(--accent-ink);
  background: var(--accent-soft);
  font-weight: 600;
}
.nav-sublist { margin: var(--space-1) 0 var(--space-2) var(--space-3); }
.nav-sublist a { font-size: var(--text-xs); color: var(--ink-faint); padding: 2px var(--space-2); }
.nav-group-label {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: var(--text-xs);
  color: var(--ink-faint);
  margin: var(--space-5) 0 var(--space-2);
}

.main-column {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--toc-w);
  gap: var(--space-6);
  padding: var(--space-6) var(--space-6) var(--space-8);
}
.main-column[data-toc="off"] { grid-template-columns: minmax(0, 1fr); }

.doc-content { min-width: 0; }
.doc-content.wide { --measure: 100%; --measure-wide: 100%; }

.toc {
  position: sticky;
  top: var(--space-6);
  max-height: calc(100vh - var(--space-8));
  overflow-y: auto;
  font-size: var(--text-xs);
  border-left: var(--rule) solid var(--line);
  padding-left: var(--space-4);
}
.toc-title {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-faint);
  margin: 0 0 var(--space-3);
  font-size: var(--text-xs);
  font-weight: 650;
}
.toc ol { list-style: none; margin: 0; padding: 0; }
.toc li { margin: 0; }
.toc a {
  display: block;
  padding: 3px 0;
  color: var(--ink-faint);
  text-decoration: none;
  line-height: 1.4;
}
.toc a:hover { color: var(--ink); }
.toc a.active { color: var(--accent-ink); font-weight: 600; }
.toc [data-depth="3"] { padding-left: var(--space-3); }
.toc [data-depth="4"] { padding-left: var(--space-5); }

.topbar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  justify-content: flex-end;
  margin-bottom: var(--space-5);
}
.topbar .crumbs { margin-right: auto; font-size: var(--text-xs); color: var(--ink-faint); }
.topbar .crumbs a { color: var(--ink-faint); }

.icon-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  font: inherit;
  font-size: var(--text-xs);
  color: var(--ink-muted);
  background: var(--bg-raised);
  border: var(--rule) solid var(--line-strong);
  border-radius: 999px;
  cursor: pointer;
}
.icon-btn:hover { color: var(--ink); border-color: var(--ink-faint); }
.nav-toggle { display: none; }

/* ---------------------------------------------------------------- prose */

.doc-content > :first-child { margin-top: 0; }

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-sans);
  line-height: 1.2;
  letter-spacing: -0.015em;
  font-weight: 650;
  scroll-margin-top: var(--space-5);
  position: relative;
}

h1, h2, h3, h4 { text-wrap: balance; }
h1 { font-size: var(--text-3xl); line-height: 1.15; margin: 0 0 var(--space-5); letter-spacing: -0.022em; }
h2 { font-size: var(--text-2xl); line-height: 1.25; margin: var(--space-7) 0 var(--space-3); }
h3 { font-size: var(--text-xl); line-height: 1.3; margin: var(--space-6) 0 var(--space-2); letter-spacing: -0.01em; }
h4 { font-size: var(--text-lg); line-height: 1.35; margin: var(--space-5) 0 var(--space-2); letter-spacing: -0.005em; }
h5, h6 {
  font-size: var(--text-sm);
  margin: var(--space-5) 0 var(--space-2);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.heading-anchor {
  position: absolute;
  left: -1.1em;
  width: 1.1em;
  color: var(--ink-faint);
  text-decoration: none;
  opacity: 0;
  transition: opacity 120ms ease-in;
  font-weight: 400;
}
h1:hover .heading-anchor, h2:hover .heading-anchor, h3:hover .heading-anchor,
h4:hover .heading-anchor, .heading-anchor:focus-visible { opacity: 1; }
@media (max-width: 60rem) { .heading-anchor { display: none; } }

p { margin: 0 0 var(--space-4); text-wrap: pretty; }

a { color: var(--accent-ink); text-decoration-thickness: 1px; text-underline-offset: 2px; }
a:hover { text-decoration-thickness: 2px; }

strong { font-weight: 650; color: var(--ink); }
em { font-style: italic; }
mark { background: var(--accent-soft); color: var(--accent-ink); padding: 0 0.15em; border-radius: 3px; }
del { color: var(--ink-faint); }
abbr[title] { text-decoration: underline dotted; cursor: help; }

hr {
  height: 0;
  margin: var(--space-6) 0;
  border: 0;
  border-top: var(--rule) solid var(--line);
}

ul, ol { margin: 0 0 var(--space-4); padding-left: var(--space-5); }
li { margin-bottom: var(--space-1); }
li > ul, li > ol { margin-top: var(--space-1); margin-bottom: var(--space-2); }
li::marker { color: var(--ink-faint); }

.task-list { list-style: none; padding-left: var(--space-1); }
.task-item { display: flex; gap: var(--space-2); align-items: baseline; }
.task-item input { margin-top: 0.35em; accent-color: var(--accent); }

/* Roman, not italic: a quoted passage here is often several sentences with
   code in it, and a paragraph of slanted text with upright code is hard going. */
blockquote {
  margin: var(--space-5) 0;
  padding: var(--space-1) 0 var(--space-1) var(--space-4);
  border-left: 2px solid var(--line-strong);
  color: var(--ink);
}
blockquote p:last-child { margin-bottom: 0; }

/* --------------------------------------------------------------- callouts */

.callout {
  margin: var(--space-5) 0;
  padding: var(--space-4) var(--space-4) var(--space-2);
  border: var(--rule) solid var(--line);
  border-left: 3px solid var(--callout-accent, var(--line-strong));
  border-radius: var(--radius-sm);
  background: var(--callout-bg, var(--bg-sunken));
}
.callout-label {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-2);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  font-weight: 650;
  letter-spacing: 0.01em;
  color: var(--callout-accent, var(--ink));
}
.callout-label svg { width: 1em; height: 1em; flex: none; fill: currentColor; }
.callout-body > :last-child { margin-bottom: var(--space-2); }
.callout-body { color: var(--ink); }
.callout-note      { --callout-accent: var(--note);      --callout-bg: var(--note-bg); }
.callout-tip       { --callout-accent: var(--tip);        --callout-bg: var(--tip-bg); }
.callout-important { --callout-accent: var(--important);  --callout-bg: var(--important-bg); }
.callout-warning   { --callout-accent: var(--warning);    --callout-bg: var(--warning-bg); }
.callout-caution   { --callout-accent: var(--caution);    --callout-bg: var(--caution-bg); }
.callout-term      { --callout-accent: var(--term);       --callout-bg: var(--term-bg); }
.callout-term .callout-label { font-variant-caps: all-small-caps; letter-spacing: 0.06em; font-size: var(--text-base); }

/* ----------------------------------------------------------------- tables */

.table-wrap {
  margin: var(--space-5) 0;
  overflow-x: auto;
  border: var(--rule) solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--bg-raised);
}
table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
thead th {
  position: sticky;
  top: 0;
  text-align: left;
  font-family: var(--font-sans);
  font-weight: 650;
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  background: var(--bg-sunken);
  border-bottom: var(--rule) solid var(--line-strong);
  padding: var(--space-2) var(--space-3);
  white-space: nowrap;
}
td { padding: var(--space-2) var(--space-3); border-bottom: var(--rule) solid var(--line); vertical-align: top; }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover { background: var(--bg-sunken); }
td code { white-space: nowrap; }

/* ------------------------------------------------------------------- code */

code {
  font-family: var(--font-mono);
  font-size: 0.875em;
  font-variant-ligatures: none;
  font-variant-numeric: tabular-nums;
}
:not(pre) > code {
  padding: 0.1em 0.32em;
  background: var(--bg-code);
  border-radius: 4px;
  overflow-wrap: break-word;
}
/* A file:line anchor is the most frequent mark on a comprehension page, often
   several to a paragraph. As a bordered, tinted, underlined chip each one
   stopped the eye; as plain green monospace it reads as a reference and stays
   out of the sentence's way. The underline returns on hover and on focus. */
a > code:only-child { padding: 0; background: none; color: var(--green); }
a:has(> code:only-child) { text-decoration: none; }
a:has(> code:only-child):hover, a:has(> code:only-child):focus-visible { text-decoration: underline; }

.code-block {
  position: relative;
  margin: var(--space-5) 0;
  background: var(--bg-code);
  border: var(--rule) solid var(--line);
  border-radius: var(--radius-sm);
  overflow: hidden;
}
.code-block figcaption {
  padding: var(--space-2) var(--space-4);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--ink-faint);
  background: var(--bg-sunken);
  border-bottom: var(--rule) solid var(--line);
}
.code-block pre {
  margin: 0;
  padding: var(--space-4);
  overflow-x: auto;
  line-height: 1.55;
  font-size: var(--text-sm);
  tab-size: 2;
}
.code-block pre code { background: none; border: 0; padding: 0; font-size: inherit; }

.copy-btn {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  padding: 2px var(--space-2);
  font: inherit;
  font-size: var(--text-xs);
  color: var(--ink-faint);
  background: var(--bg-raised);
  border: var(--rule) solid var(--line-strong);
  border-radius: 4px;
  opacity: 0;
  cursor: pointer;
  transition: opacity 120ms ease-in;
}
.code-block:hover .copy-btn, .copy-btn:focus-visible { opacity: 1; }
.code-block figcaption ~ .copy-btn { top: calc(var(--space-2) + 1.9rem); }

.tok-comment { color: var(--syn-comment); font-style: italic; }
.tok-string { color: var(--syn-string); }
.tok-keyword { color: var(--syn-keyword); }
.tok-number { color: var(--syn-number); }
.tok-function { color: var(--syn-function); }
.tok-type { color: var(--syn-type); }
.tok-attr { color: var(--syn-attr); }
.tok-tag { color: var(--syn-tag); }
.tok-meta { color: var(--syn-meta); }
.tok-punct { color: var(--syn-punct); }
.tok-ins { color: var(--syn-ins); }
.tok-del { color: var(--syn-del); }

/* --------------------------------------------------------------- diagrams */

.diagram {
  margin: var(--space-6) 0;
  padding: var(--space-5) var(--space-5) var(--space-4);
  background: var(--bg-raised);
  border: var(--rule) solid var(--line);
  border-radius: var(--radius);
  text-align: center;
  position: relative;
}
.diagram svg { height: auto; }
.diagram .mermaid svg { max-width: 100%; }
.diagram figcaption {
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  color: var(--ink-muted);
  text-align: center;
}
/* A diagram held at its minimum scale may be wider than its figure. The edge
   it runs off gets a soft shadow, which is the only sign there is more to see;
   the cover gradients travel with the content and hide the shadow at each end. */
.diagram .diagram-scroll {
  overflow-x: auto;
  background:
    linear-gradient(to right, var(--bg-raised) 40%, transparent) left / 2.5rem 100% no-repeat local,
    linear-gradient(to left, var(--bg-raised) 40%, transparent) right / 2.5rem 100% no-repeat local,
    linear-gradient(to right, var(--line-strong), transparent) left / 0.9rem 100% no-repeat scroll,
    linear-gradient(to left, var(--line-strong), transparent) right / 0.9rem 100% no-repeat scroll;
}
.diagram-expand {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  padding: 2px var(--space-2);
  font: inherit;
  font-size: var(--text-xs);
  color: var(--ink-faint);
  background: var(--bg-sunken);
  border: var(--rule) solid var(--line-strong);
  border-radius: 4px;
  cursor: pointer;
}
.diagram-expand:hover { color: var(--ink); border-color: var(--ink-faint); }
.diagram[data-variant] .diagram-scroll { cursor: zoom-in; }

/* Static (pre-rendered) diagrams ship one SVG per theme. */
.diagram[data-variant] .svg-dark { display: none; }
:root[data-theme="dark"] .diagram[data-variant] .svg-light { display: none; }
:root[data-theme="dark"] .diagram[data-variant] .svg-dark { display: block; }

.diagram-source { margin-top: var(--space-3); text-align: left; }
.diagram-source summary { font-size: var(--text-xs); color: var(--ink-faint); cursor: pointer; }
.diagram-source pre {
  margin: var(--space-2) 0 0;
  padding: var(--space-3);
  overflow-x: auto;
  font-size: var(--text-xs);
  background: var(--bg-code);
  border-radius: var(--radius-sm);
}

dialog.lightbox {
  width: min(96vw, 90rem);
  max-width: none;
  max-height: 92vh;
  padding: var(--space-5);
  background: var(--bg-raised);
  color: var(--ink);
  border: var(--rule) solid var(--line-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
dialog.lightbox::backdrop { background: rgb(0 0 0 / 0.55); backdrop-filter: blur(2px); }
dialog.lightbox svg { width: 100%; height: auto; max-height: 80vh; }
dialog.lightbox .lightbox-close { position: absolute; top: var(--space-3); right: var(--space-3); }

/* Inline SVG authored directly in the document. */
.doc-content > svg, .doc-figure > svg { display: block; max-width: 100%; height: auto; margin: var(--space-5) auto; }

.doc-figure { margin: var(--space-6) 0; }
.doc-figure figcaption { margin-top: var(--space-2); font-size: var(--text-xs); color: var(--ink-faint); text-align: center; }
.doc-columns, .doc-grid {
  display: grid;
  gap: var(--space-5);
  margin: var(--space-5) 0;
  grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr));
}
.doc-columns > *, .doc-grid > * { min-width: 0; }

img { max-width: 100%; height: auto; border-radius: var(--radius-sm); }

/* -------------------------------------------------------------- footnotes */

.footnotes {
  margin-top: var(--space-7);
  padding-top: var(--space-4);
  border-top: var(--rule) solid var(--line);
  font-size: var(--text-sm);
  color: var(--ink-muted);
}
.footnotes h2 { font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.08em; border: 0; margin: 0 0 var(--space-3); }
.footnote-ref a { text-decoration: none; padding: 0 0.15em; }
.footnote-back { text-decoration: none; }
:target { background: var(--accent-soft); border-radius: 3px; }

/* ----------------------------------------------------------------- footer */

.page-nav {
  display: flex;
  gap: var(--space-4);
  justify-content: space-between;
  margin-top: var(--space-7);
  padding-top: var(--space-4);
  border-top: var(--rule) solid var(--line);
  font-size: var(--text-sm);
}
.page-nav a { display: block; color: var(--ink-muted); text-decoration: none; }
.page-nav a:hover { color: var(--accent-ink); }
.page-nav .label { display: block; font-size: var(--text-xs); color: var(--ink-faint); }

.doc-footer {
  margin-top: var(--space-6);
  font-size: var(--text-xs);
  color: var(--ink-faint);
}
.doc-footer code { font-size: inherit; }

/* ------------------------------------------------------------ single-file */

.doc-section { padding-bottom: var(--space-7); }
.doc-section + .doc-section { border-top: var(--rule) solid var(--line); padding-top: var(--space-7); }

/* ------------------------------------------------------------ responsive */

@media (max-width: 78rem) {
  .main-column { grid-template-columns: minmax(0, 1fr); }
  .toc { display: none; }
}

@media (max-width: 60rem) {
  .doc-shell { grid-template-columns: minmax(0, 1fr); }
  .sidebar {
    position: static;
    height: auto;
    border-right: 0;
    border-bottom: var(--rule) solid var(--line);
  }
  .sidebar[data-collapsed="true"] .nav-body { display: none; }
  .nav-toggle { display: inline-flex; }
  .main-column { padding: var(--space-5) var(--space-4) var(--space-7); }
}

/* ------------------------------------------------- manual layout refinements */

/*
 * The technical-manual direction: dense and navigable, but on white with
 * hairlines rather than borders. Heavier rules and striped rows read as clutter
 * at this density, and the micro-header treatment is what reads as considered.
 */

.sidebar { background: var(--bg-sunken); }
.nav-list a { border-radius: 5px; }
.nav-list a[aria-current="page"] { background: var(--accent-soft); color: var(--green-deep); border-left-color: var(--green); }
.toc a.active { color: var(--green); }


thead th {
  background: var(--bg-raised);
  color: var(--green-deep);
  font-size: var(--text-xs);
  letter-spacing: 0.1em;
  border-bottom: var(--rule) solid var(--line-strong);
}
tbody tr:hover { background: var(--accent-soft); }
td code { color: var(--green-deep); }
td a > code:only-child { color: var(--green); white-space: normal; overflow-wrap: anywhere; }

.code-block figcaption {
  background: var(--bg-raised);
  color: var(--ink-faint);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: var(--text-xs);
}
.tok-keyword { font-weight: 600; }

.diagram { background: var(--bg-raised); }

.callout { background: var(--bg-raised); box-shadow: none; }
.callout-term .callout-label, .callout-important .callout-label { color: var(--green-deep); }

ul li::marker { color: var(--green-mid); }

/* ---------------------------------------------------------------- outline */

/*
 * The one list of sections. Top-level sections are numbered so a reader can say
 * "section four" to a colleague; sub-sections hang off a hairline, which shows
 * the nesting without a second indent level of text.
 */
.nav-outline { counter-reset: section; margin: var(--space-2) 0 var(--space-3); }
.nav-outline li { margin: 0; }
.nav-outline a {
  font-size: var(--text-sm);
  line-height: 1.4;
  color: var(--ink-muted);
  padding: var(--space-1) var(--space-2);
  margin-left: 0;
}
.nav-outline [data-depth="2"] { counter-increment: section; }
.nav-outline [data-depth="2"] > a { display: grid; grid-template-columns: 1.5em minmax(0, 1fr); }
.nav-outline [data-depth="2"] > a::before {
  content: counter(section);
  color: var(--ink-faint);
  font-variant-numeric: tabular-nums;
}
.nav-outline [data-depth="3"] { margin-left: calc(var(--space-2) + 0.45em); border-left: var(--rule) solid var(--line-strong); }
.nav-outline [data-depth="3"] > a { padding-left: calc(1.05em - var(--rule)); color: var(--ink-faint); border-radius: 0 5px 5px 0; }
.nav-outline a.active { color: var(--green-deep); background: var(--accent-soft); font-weight: 600; }
.nav-outline [data-depth="2"] > a.active::before { color: var(--green); }

/* ---------------------------------------------------------------- measure */

/*
 * Each block is held to its own measure rather than the column being capped as
 * a whole, so prose can be narrower than a diagram beside it. Every block
 * starts at the left edge; the spare width is on the right. Written as a right
 * margin (not max-width) so the blocks' own vertical margins, and their
 * collapsing, are left exactly as they were.
 */
:is(.doc-content, .doc-section) > :not(.doc-section) {
  margin-left: 0;
  margin-right: max(0px, calc(100% - var(--measure)));
}
:is(.doc-content, .doc-section) > :is(.diagram, .table-wrap, .doc-columns, .doc-grid, .doc-figure) {
  margin-left: 0;
  margin-right: max(0px, calc(100% - var(--measure-wide)));
}


/* ------------------------------------------------------------------ flow */

/*
 * A flow is a set of use cases, each a row of numbered steps. On the page it is
 * a compact figure: one row per use case. Blown up, the rows become lanes that
 * line up step for step, a step shared by every use case is drawn once across
 * all the lanes, and the reader walks the path with the detail underneath.
 *
 * Without scripts, and in print, the figure is what the markup says it is:
 * named, numbered lists.
 */
.flow {
  margin: var(--space-6) 0;
  border: var(--rule) solid var(--line);
  border-radius: var(--radius);
  background: var(--bg-raised);
  position: relative;
}
.flow > figcaption { padding: var(--space-3) var(--space-4); border-top: var(--rule) solid var(--line); font-size: var(--text-sm); color: var(--ink-muted); }
.flow-cases { padding: var(--space-4) var(--space-5) var(--space-2); }
.flow-case-name { margin: 0 0 var(--space-1); font-weight: 650; }
.flow-lede { margin: 0 0 var(--space-2); color: var(--ink-muted); font-size: var(--text-sm); }
.flow-steps { margin: 0 0 var(--space-4); }
.flow-label::after { content: ". "; }

.flow.is-live .flow-cases { display: none; }
.flow.is-live { cursor: zoom-in; }
.flow-preview { padding: var(--space-4) var(--space-4) var(--space-3); display: grid; gap: var(--space-3); }
.flow-preview[hidden] { display: none; }
.flow-row-name { display: block; margin-bottom: var(--space-1); font-size: var(--text-xs); letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-faint); }
.flow-row { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.flow-pill {
  display: inline-flex; align-items: baseline; gap: 0.4em;
  padding: 2px var(--space-2);
  font-size: var(--text-xs); line-height: 1.5;
  color: var(--green-deep); background: var(--accent-soft);
  border: var(--rule) solid var(--line-strong); border-radius: 5px;
}
.flow-pill .n { color: var(--ink-faint); font-variant-numeric: tabular-nums; }
.flow-pill.is-shared { background: var(--green); border-color: var(--green-deep); color: #fff; }
.flow-pill.is-shared .n { color: #fff; }
.flow-open {
  position: absolute; top: var(--space-2); right: var(--space-2);
  padding: 2px var(--space-2);
  font: inherit; font-size: var(--text-xs);
  color: var(--ink-faint); background: var(--bg-sunken);
  border: var(--rule) solid var(--line-strong); border-radius: 4px; cursor: pointer;
}

dialog.flowbox {
  width: min(96vw, 78rem);
  max-width: none;
  padding: 0;
  background: var(--bg-raised);
  color: var(--ink);
  border: var(--rule) solid var(--line-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
dialog.flowbox::backdrop { background: rgb(0 0 0 / 0.55); backdrop-filter: blur(2px); }
.flowbox-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) var(--space-5); border-bottom: var(--rule) solid var(--line); }
.flowbox-title { margin: 0; font-weight: 650; }
.flow-lanes { display: grid; gap: var(--space-3) 0; padding: var(--space-5) var(--space-5) var(--space-5) var(--space-4); align-items: stretch; }
.flow-lane-label {
  grid-column: 1; align-self: center; margin-right: var(--space-4);
  font: inherit; font-size: var(--text-sm); text-align: left;
  padding: var(--space-1) var(--space-3);
  color: var(--ink-faint); background: none;
  border: 0; border-radius: 999px; cursor: pointer;
}
.flow-lane-label[aria-selected="true"] { color: var(--green-deep); font-weight: 600; background: var(--accent-soft); }
.flow-cell { position: relative; display: flex; padding: 0 var(--space-1); transition: opacity 180ms ease-out; }
.flow-cell::before { content: ""; position: absolute; left: 0; right: 0; top: 50%; border-top: 1.5px solid var(--line-strong); }
.flow-cell.is-first::before { left: 50%; }
.flow-cell.is-last::before { right: 50%; }
.flow-cell.is-passed::before { border-top-color: var(--green-mid); }
.flow-cell.is-off { opacity: 0.38; }
.flow-cell.is-merged { opacity: 1; }
.flow-cell.is-merged::before { display: none; }
.flow-chip {
  position: relative; flex: 1;
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.4em;
  align-items: baseline; align-content: center;
  min-height: 3.4rem;
  padding: var(--space-2) 0.6rem;
  font: inherit; font-size: var(--text-sm); line-height: 1.3; font-weight: 500; text-align: left;
  color: var(--ink); background: var(--bg-raised);
  border: 1.5px solid var(--line-strong); border-radius: var(--radius-sm);
  cursor: pointer;
}
.flow-chip .n { font-size: var(--text-xs); color: var(--ink-faint); font-variant-numeric: tabular-nums; }
.flow-chip small { grid-column: 2; font-size: var(--text-xs); font-weight: 400; color: var(--ink-faint); }
.flow-chip:hover { border-color: var(--green-mid); }
.flow-cell.is-passed .flow-chip { border-color: var(--green-mid); background: var(--accent-soft); color: var(--green-deep); }
.flow-cell.is-on .flow-chip { background: var(--green); border-color: var(--green-deep); color: #fff; }
.flow-cell.is-on .flow-chip .n, .flow-cell.is-on .flow-chip small { color: #fff; }
.flow-detail { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-5); align-items: start; padding: var(--space-4) var(--space-5) var(--space-5); border-top: var(--rule) solid var(--line); min-height: 10rem; }
.flow-count { margin: 0 0 var(--space-1); font-size: var(--text-xs); letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-faint); }
.flow-step-title { margin: 0 0 var(--space-1); font-size: var(--text-xl); font-weight: 650; }
.flow-step-text { margin: 0; max-width: 46rem; }
.flow-nav { display: flex; gap: var(--space-2); align-self: end; }
.flow-nav button[disabled] { opacity: 0.4; cursor: default; }

/* ------------------------------------------------------------------ book */

/*
 * A wide screen is a landscape page, and one tall column of text on a landscape
 * page is a ribbon: two thirds of the width idle while the reader scrolls. So on
 * a wide screen the document is set like an open book. The text flows through
 * two columns that exactly fill the window, and the reader turns pages sideways
 * instead of scrolling down. Nothing is cut to fit: the columns simply continue
 * to the right, one screen at a time.
 *
 * It is a layout, not a mode the content knows about. Narrow screens, print and
 * a reader who switches it off (data-view="scroll") all get the plain scrolling
 * page, and with scripts disabled the columns still scroll sideways by hand.
 */
.book-bar, .view-toggle, .book-spacer { display: none; }

@media screen and (min-width: 60.01rem) {
  .view-toggle { display: inline-flex; }

  body:not([data-view="scroll"]) .main-column {
    height: 100vh;
    grid-template-rows: minmax(0, 1fr);
    padding: var(--space-4) var(--space-6) var(--space-3);
  }
  body:not([data-view="scroll"]) .doc-content { height: 100%; display: flex; flex-direction: column; }
  body:not([data-view="scroll"]) .doc-content > * { margin-left: 0; margin-right: 0; }
  body:not([data-view="scroll"]) .doc-content > .topbar { flex: none; margin-bottom: var(--space-4); }

  body:not([data-view="scroll"]) .book {
    flex: 1;
    min-height: 0;
    columns: 2;
    column-gap: var(--space-8);
    column-fill: auto;
    column-rule: var(--rule) solid var(--line);
    overflow-x: auto;
    overflow-y: hidden;
  }
  /* Scripts take over the paging and hide the scrollbar they replace. */
  body:not([data-view="scroll"]) .book.is-paged { overflow-x: hidden; }
  body:not([data-view="scroll"]) .book > *,
  body:not([data-view="scroll"]) .book .doc-section > * { margin-left: 0; margin-right: 0; }
  body:not([data-view="scroll"]) .book > :first-child { margin-top: 0; }
  body:not([data-view="scroll"]) .book > .book-spacer { display: block; break-before: column; height: 1px; margin: 0; }

  /* Keep a thing and its caption, or a heading and its first line, together. */
  body:not([data-view="scroll"]) .book :is(.diagram, .flow, .callout, blockquote, .code-block, tr, li, .doc-figure) { break-inside: avoid; }
  body:not([data-view="scroll"]) .book :is(h1, h2, h3, h4) { break-after: avoid; }
  body:not([data-view="scroll"]) .book p { orphans: 2; widows: 2; }

  /* A diagram is one column wide here, so it scales to the column instead of
     holding its minimum size and running off the page. Expand shows it large. */
  body:not([data-view="scroll"]) .book .diagram svg { min-width: 0 !important; max-height: 58vh; }
  body:not([data-view="scroll"]) .book .diagram .diagram-scroll { overflow: visible; background: none; }
  /* A scrolling box cannot be split between columns, so a long table would run
     off the bottom of the page. Without its own scrollbar it breaks row by row. */
  body:not([data-view="scroll"]) .book .table-wrap { overflow: visible; }
  body:not([data-view="scroll"]) .book thead th { position: static; }

  body:not([data-view="scroll"]) .book-bar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: var(--space-3);
    padding-top: var(--space-3);
    border-top: var(--rule) solid var(--line);
    font-size: var(--text-xs);
    color: var(--ink-faint);
    font-variant-numeric: tabular-nums;
  }
  .book-nav { display: flex; gap: var(--space-2); }
  .book-nav button[disabled] { opacity: 0.4; cursor: default; }
}

/* ---------------------------------------------------------------- print */

@media print {
  :root { --bg: #fff; --bg-raised: #fff; --bg-sunken: #fff; --bg-code: #f6f6f4; --ink: #000; --line: #ccc; }
  .sidebar, .toc, .topbar, .copy-btn, .diagram-expand, .page-nav, .nav-filter, .book-bar, .flow-preview { display: none !important; }
  .flow.is-live .flow-cases { display: block !important; }
  .doc-shell, .main-column { display: block; padding: 0; }
  .doc-content { --measure: 100%; --measure-wide: 100%; }
  a { color: inherit; text-decoration: underline; }
  a[href^="http"]::after { content: " (" attr(href) ")"; font-size: 0.8em; color: #555; }
  h1, h2, h3, h4 { break-after: avoid; }
  .code-block, .diagram, .callout, .table-wrap, figure, blockquote { break-inside: avoid; }
  .diagram[data-variant] .svg-dark { display: none !important; }
}
`;

/**
 * Progressive-enhancement behaviour: nothing here is required to read the page.
 * Theme toggle, TOC tracking, nav filter, copy buttons, diagram lightbox.
 */
export const THEME_JS = String.raw`
(() => {
  const root = document.documentElement;

  // --- theme -------------------------------------------------------------
  const STORE = 'comprehend-theme';
  const apply = (mode) => {
    // 'auto' resolves to light; it never defers to the operating system.
    // Removing the attribute hands the choice to prefers-color-scheme, which
    // renders a page intended as a light document dark on a dark machine.
    root.setAttribute('data-theme', mode === 'dark' ? 'dark' : 'light');
    for (const btn of document.querySelectorAll('[data-theme-toggle]')) {
      const label = mode === 'dark' ? 'Dark' : mode === 'light' ? 'Light' : 'Auto';
      btn.setAttribute('aria-label', 'Colour theme: ' + label);
      const text = btn.querySelector('[data-theme-label]');
      if (text) text.textContent = label;
    }
    if (window.comprehend && typeof window.comprehend.onThemeChange === 'function') window.comprehend.onThemeChange(mode);
  };
  let stored = null;
  try { stored = localStorage.getItem(STORE); } catch {}
  if (stored) apply(stored);
  else apply('auto');

  for (const btn of document.querySelectorAll('[data-theme-toggle]')) {
    btn.addEventListener('click', () => {
      const order = ['auto', 'light', 'dark'];
      const current = root.getAttribute('data-theme') ?? 'auto';
      const next = order[(order.indexOf(current) + 1) % order.length];
      apply(next);
      try { next === 'auto' ? localStorage.removeItem(STORE) : localStorage.setItem(STORE, next); } catch {}
    });
  }

  // --- body font ---------------------------------------------------------
  const FONT_STORE = 'comprehend-font';
  const applyFont = (font) => {
    document.body.setAttribute('data-font', font);
    for (const btn of document.querySelectorAll('[data-font-toggle]')) {
      const text = btn.querySelector('[data-font-label]');
      if (text) text.textContent = font === 'serif' ? 'Serif' : 'Sans';
    }
  };
  let storedFont = null;
  try { storedFont = localStorage.getItem(FONT_STORE); } catch {}
  applyFont(storedFont === 'serif' ? 'serif' : 'sans');
  for (const btn of document.querySelectorAll('[data-font-toggle]')) {
    btn.addEventListener('click', () => {
      const next = document.body.getAttribute('data-font') === 'serif' ? 'sans' : 'serif';
      applyFont(next);
      try { localStorage.setItem(FONT_STORE, next); } catch {}
    });
  }

  // --- copy buttons ------------------------------------------------------
  for (const btn of document.querySelectorAll('[data-copy]')) {
    btn.addEventListener('click', async () => {
      const code = btn.parentElement.querySelector('pre');
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code.innerText);
        const previous = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = previous; }, 1400);
      } catch {
        btn.textContent = 'Press Ctrl+C';
      }
    });
  }

  // --- flow ----------------------------------------------------------------
  // Each flow figure is written as named, numbered lists. Here it becomes a
  // compact figure on the page and, blown up, lanes the reader can walk.
  // (Built before the book measures its pages: the compact figure is a
  // different height from the lists it replaces.)
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.trim(); };
  const soften = (text) => text.replace(/([a-z])([A-Z])/g, '$1\u200b$2');
  for (const figure of document.querySelectorAll('[data-flow]')) {
    const cases = [...figure.querySelectorAll('[data-flow-case]')].map((el) => ({
      name: el.querySelector('[data-flow-name]')?.textContent.trim() ?? '',
      steps: [...el.querySelectorAll('[data-flow-step]')].map((li) => ({
        label: li.querySelector('[data-flow-label]')?.textContent.trim() ?? '',
        html: li.querySelector('[data-flow-text]')?.innerHTML ?? '',
      })),
    }));
    if (!cases.length || typeof HTMLDialogElement === 'undefined') continue;
    const title = figure.querySelector('[data-flow-title]')?.textContent.trim() ?? '';
    const span = Math.max(...cases.map((k) => k.steps.length));
    // A label used by more than one use case is a shared step.
    const uses = new Map();
    for (const k of cases) for (const label of new Set(k.steps.map((x) => x.label))) uses.set(label, (uses.get(label) ?? 0) + 1);
    const shared = (label) => Boolean(label) && (uses.get(label) ?? 0) > 1;
    // Drawn once across every lane only when it sits at the same step in all.
    const merged = (i) => cases.length > 1 && cases.every((k) => k.steps[i] && k.steps[i].label === cases[0].steps[i]?.label && k.steps[i].label);

    // The compact figure on the page.
    const preview = figure.querySelector('[data-flow-preview]');
    for (const k of cases) {
      const wrap = document.createElement('div');
      if (k.name) { const name = document.createElement('span'); name.className = 'flow-row-name'; name.textContent = k.name; wrap.append(name); }
      const row = document.createElement('div'); row.className = 'flow-row';
      k.steps.forEach((x, i) => {
        const pill = document.createElement('span'); pill.className = 'flow-pill' + (shared(x.label) ? ' is-shared' : '');
        const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
        pill.append(n, document.createTextNode(x.label)); row.append(pill);
      });
      wrap.append(row); preview.append(wrap);
    }
    const open = document.createElement('button'); open.type = 'button'; open.className = 'flow-open'; open.textContent = 'Step through';
    figure.prepend(open);
    preview.hidden = false;
    figure.classList.add('is-live');

    // The blow-up, built on first use.
    let box = null;
    const build = () => {
      box = document.createElement('dialog'); box.className = 'flowbox'; box.setAttribute('aria-label', title || 'Flow');
      const head = document.createElement('div'); head.className = 'flowbox-head';
      const heading = document.createElement('p'); heading.className = 'flowbox-title'; heading.textContent = title;
      const close = document.createElement('button'); close.type = 'button'; close.className = 'icon-btn'; close.textContent = 'Close';
      head.append(heading, close);
      const lanes = document.createElement('div'); lanes.className = 'flow-lanes'; lanes.setAttribute('role', 'tablist');
      lanes.style.gridTemplateColumns = 'auto repeat(' + span + ', minmax(0, 1fr))';
      const detail = document.createElement('div'); detail.className = 'flow-detail';
      const body = document.createElement('div');
      const count = document.createElement('p'); count.className = 'flow-count';
      const stepTitle = document.createElement('p'); stepTitle.className = 'flow-step-title';
      const stepText = document.createElement('p'); stepText.className = 'flow-step-text';
      body.append(count, stepTitle, stepText);
      const nav = document.createElement('div'); nav.className = 'flow-nav';
      const prev = document.createElement('button'); prev.type = 'button'; prev.className = 'icon-btn'; prev.textContent = 'Previous';
      const next = document.createElement('button'); next.type = 'button'; next.className = 'icon-btn'; next.textContent = 'Next';
      nav.append(prev, next); detail.append(body, nav);
      box.append(head, lanes, detail); document.body.append(box);

      let c = 0, s = 0; const cells = [], labels = [];
      cases.forEach((k, ci) => {
        const label = document.createElement('button'); label.type = 'button'; label.className = 'flow-lane-label'; label.setAttribute('role', 'tab');
        label.textContent = k.name || 'Flow ' + (ci + 1); label.style.gridRow = ci + 1;
        label.addEventListener('click', () => { c = ci; s = 0; paint(); });
        lanes.append(label); labels.push(label);
        k.steps.forEach((x, i) => {
          const isMerged = merged(i);
          if (isMerged && ci > 0) return;
          const cell = document.createElement('div');
          cell.className = 'flow-cell' + (isMerged ? ' is-merged' : '') + (i === 0 ? ' is-first' : '') + (i === k.steps.length - 1 ? ' is-last' : '');
          cell.style.gridColumn = i + 2;
          cell.style.gridRow = isMerged ? '1 / span ' + cases.length : ci + 1;
          const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'flow-chip';
          const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
          const t = document.createElement('span'); t.textContent = soften(x.label);
          chip.append(n, t);
          if (shared(x.label)) { const sm = document.createElement('small'); sm.textContent = isMerged ? 'shared by all' : 'shared'; chip.append(sm); }
          chip.addEventListener('click', () => { if (!isMerged) c = ci; s = i; paint(); });
          cell.append(chip); lanes.append(cell); cells.push({ cell, ci: isMerged ? -1 : ci, i });
        });
      });
      const paint = () => {
        const k = cases[c]; s = Math.min(s, k.steps.length - 1); const step = k.steps[s];
        labels.forEach((l, i) => l.setAttribute('aria-selected', String(i === c)));
        for (const x of cells) {
          const mine = x.ci === c || x.ci === -1;
          x.cell.classList.toggle('is-off', !mine);
          x.cell.classList.toggle('is-on', mine && x.i === s);
          x.cell.classList.toggle('is-passed', mine && x.i < s);
        }
        count.textContent = (k.name ? k.name + ' \u00b7 ' : '') + 'step ' + (s + 1) + ' of ' + k.steps.length + (shared(step.label) ? ' \u00b7 shared' : '');
        stepTitle.textContent = step.label; stepText.innerHTML = step.html;
        prev.disabled = s === 0; next.disabled = s === k.steps.length - 1;
      };
      prev.addEventListener('click', () => { if (s > 0) { s -= 1; paint(); } });
      next.addEventListener('click', () => { if (s < cases[c].steps.length - 1) { s += 1; paint(); } });
      close.addEventListener('click', () => box.close());
      box.addEventListener('click', (event) => { if (event.target === box) box.close(); });
      box.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight') { event.preventDefault(); next.click(); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); prev.click(); }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); c = (c + (event.key === 'ArrowDown' ? 1 : cases.length - 1)) % cases.length; paint(); }
      });
      paint();
    };
    figure.addEventListener('click', (event) => {
      if (event.target.closest('a')) return;
      if (!box) build();
      box.showModal();
    });
  }

  // --- book ----------------------------------------------------------------
  // On a wide screen the document is two columns that fill the window and
  // continue to the right. This turns that strip into pages: one screen per
  // step, by button, key, wheel or an outline link.
  const book = document.querySelector('[data-book]');
  const wide = window.matchMedia('(min-width: 60.01rem)');
  // A reader who asked for less motion gets page turns that cut, not slide.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const VIEW_STORE = 'comprehend-view';
  let storedView = null;
  try { storedView = localStorage.getItem(VIEW_STORE); } catch {}
  const applyView = (view) => {
    document.body.setAttribute('data-view', view === 'scroll' ? 'scroll' : 'pages');
    for (const btn of document.querySelectorAll('[data-view-toggle]')) {
      const text = btn.querySelector('[data-view-label]');
      if (text) text.textContent = view === 'scroll' ? 'Scroll' : 'Pages';
    }
  };
  applyView(storedView === 'scroll' ? 'scroll' : 'pages');
  const bookActive = () => Boolean(book) && wide.matches && document.body.getAttribute('data-view') !== 'scroll';

  if (book) {
    const location = document.querySelector('[data-book-location]');
    const prevBtn = document.querySelector('[data-book-prev]');
    const nextBtn = document.querySelector('[data-book-next]');
    const outline = [...document.querySelectorAll('.nav-outline a[href^="#"]')];
    const outlineTargets = outline.map((a) => document.getElementById(a.getAttribute('href').slice(1)));
    let page = 0;
    let held = null;

    const step = () => book.clientWidth + (parseFloat(getComputedStyle(book).columnGap) || 0);
    // The strip is a row of columns, two to a page. An odd number of columns
    // would leave the last page half a screen wide, and the browser cannot
    // scroll that far, so the final column could never sit on the left. A
    // blank column evens it out.
    const gap = () => parseFloat(getComputedStyle(book).columnGap) || 0;
    const columns = () => Math.max(1, Math.round((book.scrollWidth + gap()) / (step() / 2)));
    const spacer = document.createElement('div');
    spacer.className = 'book-spacer';
    spacer.setAttribute('aria-hidden', 'true');
    const balance = () => {
      spacer.remove();
      if (bookActive() && columns() % 2 === 1) book.append(spacer);
    };
    const pageCount = () => Math.max(1, Math.ceil(columns() / 2));
    const pageOf = (el) => {
      const left = el.getBoundingClientRect().left - book.getBoundingClientRect().left + book.scrollLeft;
      return Math.max(0, Math.floor((left + 2) / step()));
    };
    const refresh = () => {
      const total = pageCount();
      if (location) location.textContent = 'Page ' + (page + 1) + ' of ' + total;
      if (prevBtn) prevBtn.disabled = page <= 0;
      if (nextBtn) nextBtn.disabled = page >= total - 1;
      // The outline marks the first section that starts on this page, or, on
      // a page where none starts, the section still being read.
      const starts = outlineTargets.map((target) => (target ? pageOf(target) : -1));
      let current = starts.indexOf(page);
      if (current < 0) starts.forEach((at, i) => { if (at >= 0 && at < page) current = i; });
      outline.forEach((a, i) => a.classList.toggle('active', i === current));
    };
    const go = (to, instant) => {
      page = Math.min(Math.max(0, to), pageCount() - 1);
      // Following a link can nudge the strip downwards as well as sideways; a
      // page is always read from its top.
      book.scrollTop = 0;
      book.scrollTo({ left: page * step(), top: 0, behavior: instant || calm.matches ? 'auto' : 'smooth' });
      // Remember what the reader is looking at, not the page number: when the
      // window changes size the same words land on a different page.
      held = [...book.children].find((el) => el !== spacer && pageOf(el) >= page) ?? null;
      refresh();
    };
    const goToHash = (instant) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (target && book.contains(target)) go(pageOf(target), instant);
    };
    const enter = () => {
      book.classList.toggle('is-paged', bookActive());
      balance();
      if (!bookActive()) return;
      go(held ? pageOf(held) : page, true);
    };

    if (prevBtn) prevBtn.addEventListener('click', () => go(page - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => go(page + 1));
    window.addEventListener('hashchange', () => { if (bookActive()) goToHash(false); });
    // An in-page link scrolls the strip to wherever the target sits; put it
    // back on a page boundary.
    for (const a of document.querySelectorAll('a[href^="#"]')) {
      a.addEventListener('click', () => { if (bookActive()) setTimeout(() => goToHash(false), 0); });
    }
    document.addEventListener('keydown', (event) => {
      if (!bookActive() || event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^(input|textarea|select)$/i.test(event.target.tagName) || document.querySelector('dialog[open]')) return;
      const forward = event.key === 'ArrowRight' || event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey);
      const back = event.key === 'ArrowLeft' || event.key === 'PageUp' || (event.key === ' ' && event.shiftKey);
      if (forward || back) { event.preventDefault(); go(page + (forward ? 1 : -1)); }
      else if (event.key === 'Home') { event.preventDefault(); go(0); }
      else if (event.key === 'End') { event.preventDefault(); go(pageCount() - 1); }
    });
    // A reader's hand still scrolls down. Turn that into page turns, one per
    // gesture, rather than leaving the wheel dead.
    let wheelSum = 0;
    let wheelLock = 0;
    book.addEventListener('wheel', (event) => {
      if (!bookActive()) return;
      let node = event.target;
      for (; node && node !== book; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) return;
      }
      event.preventDefault();
      const now = Date.now();
      if (now < wheelLock) return;
      wheelSum += Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (Math.abs(wheelSum) > 50) { go(page + (wheelSum > 0 ? 1 : -1)); wheelSum = 0; wheelLock = now + 420; }
    }, { passive: false });

    for (const btn of document.querySelectorAll('[data-view-toggle]')) {
      btn.addEventListener('click', () => {
        const next = document.body.getAttribute('data-view') === 'scroll' ? 'pages' : 'scroll';
        applyView(next);
        try { localStorage.setItem(VIEW_STORE, next); } catch {}
        if (next === 'scroll') book.scrollLeft = 0;
        enter();
      });
    }
    // Re-seat the page the moment the strip changes size, before it is painted
    // at the old offset. The timer is the fallback where that is unavailable.
    let resizeTimer = 0;
    const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(enter, 80); };
    if (typeof ResizeObserver === 'function') {
      let seen = '';
      new ResizeObserver(() => {
        const size = book.clientWidth + 'x' + book.clientHeight;
        if (size !== seen) { seen = size; enter(); }
      }).observe(book);
    } else {
      window.addEventListener('resize', onResize);
    }
    if (typeof wide.addEventListener === 'function') wide.addEventListener('change', enter);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(enter);
    for (const btn of document.querySelectorAll('[data-font-toggle]')) btn.addEventListener('click', onResize);
    enter();
    if (bookActive() && window.location.hash) goToHash(true);
  }

  // --- table of contents highlighting -----------------------------------
  // The outline in the sidebar is the usual target; '.toc' is the fallback
  // list on a page rendered without a sidebar.
  const tocLinks = [...document.querySelectorAll('.nav-outline a[href^="#"], .toc a[href^="#"]')];
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const byId = new Map(tocLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const targets = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    let activeId = null;
    const observer = new IntersectionObserver(
      (entries) => {
        // In the book layout the pager marks the outline; see "book" above.
        if (bookActive()) return;
        for (const entry of entries) {
          if (entry.isIntersecting) activeId = entry.target.id;
        }
        for (const [id, link] of byId) link.classList.toggle('active', id === activeId);
      },
      { rootMargin: '-10% 0px -70% 0px', threshold: [0, 1] },
    );
    for (const target of targets) observer.observe(target);
  }

  // --- nav filter --------------------------------------------------------
  const filter = document.querySelector('.nav-filter');
  if (filter) {
    const entries = [...document.querySelectorAll('.nav-list li')];
    filter.addEventListener('input', () => {
      const q = filter.value.trim().toLowerCase();
      for (const li of entries) {
        const text = li.textContent.toLowerCase();
        li.style.display = !q || text.includes(q) ? '' : 'none';
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !/^(input|textarea|select)$/i.test(event.target.tagName)) {
        event.preventDefault();
        filter.focus();
        filter.select();
      }
    });
  }

  // --- mobile nav --------------------------------------------------------
  const sidebar = document.querySelector('.sidebar');
  const navToggle = document.querySelector('.nav-toggle');
  if (sidebar && navToggle) {
    const setCollapsed = (collapsed) => {
      sidebar.setAttribute('data-collapsed', String(collapsed));
      navToggle.setAttribute('aria-expanded', String(!collapsed));
    };
    setCollapsed(window.matchMedia('(max-width: 60rem)').matches);
    navToggle.addEventListener('click', () => setCollapsed(sidebar.getAttribute('data-collapsed') !== 'true'));
  }

  // --- diagram lightbox --------------------------------------------------
  const dialog = document.querySelector('dialog.lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    const stage = dialog.querySelector('[data-lightbox-stage]');
    for (const btn of document.querySelectorAll('[data-expand]')) {
      btn.addEventListener('click', () => {
        const figure = btn.closest('.diagram');
        if (!figure) return;
        const visible = [...figure.querySelectorAll('svg, img')].find((el) => el.offsetParent !== null) ?? figure.querySelector('svg, img');
        stage.innerHTML = visible ? visible.outerHTML : figure.innerHTML;
        dialog.showModal();
      });
    }
    // The picture itself is a way in, not only the small button beside it.
    for (const area of document.querySelectorAll('.diagram[data-variant] .diagram-scroll')) {
      area.addEventListener('click', () => { const btn = area.closest('.diagram').querySelector('[data-expand]'); if (btn) btn.click(); });
    }
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    const close = dialog.querySelector('.lightbox-close');
    if (close) close.addEventListener('click', () => dialog.close());
  }
})();
`;
