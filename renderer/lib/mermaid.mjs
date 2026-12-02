/**
 * Mermaid has an awkward property for a documentation pipeline: it is a
 * *browser* renderer for a *build-time* artefact. Three strategies trade off
 * fidelity, offline-safety and toolchain weight, so the renderer supports all
 * three and picks the best one available rather than forcing a choice:
 *
 * | Mode   | Diagram becomes            | Needs                    | Offline |
 * |--------|----------------------------|--------------------------|---------|
 * | `mmdc` | static inline SVG, per theme | `@mermaid-js/mermaid-cli` | yes    |
 * | `js`   | client-rendered SVG        | vendored mermaid or a CDN | vendored only |
 * | `code` | captioned source block     | nothing                  | yes     |
 *
 * `mmdc` is the quality ceiling: the SVG is in the file, it prints, it needs no
 * JavaScript, and it can be rendered twice so light and dark each get a diagram
 * drawn for them. Everything else is graceful degradation, and the chosen mode
 * is always reported so a doc set never *silently* ships worse diagrams.
 */

import { spawn } from 'node:child_process';
import { access, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DARK_PALETTE, PALETTE } from './theme.mjs';


/**
 * Mermaid theme variables built from the shared palette, so a diagram's green is
 * the page's green. Mermaid bakes colours into the SVG it emits, which is why
 * this cannot be left to CSS.
 *
 * One ramp per theme, built the same way from the matching palette. Mermaid's
 * own dark theme is not usable here: it derives everything from a mid-grey
 * background, so its clusters and edge-label chips land as grey blocks floating
 * on a page whose background is near-black. Naming the same roles against
 * DARK_PALETTE keeps a diagram's green the page's green in both themes.
 */
const mermaidVariables = (palette) => ({
  background: palette.page,
  primaryColor: palette.greenWash,
  primaryBorderColor: palette.green,
  primaryTextColor: palette.greenDeep,
  secondaryColor: palette.surface,
  secondaryBorderColor: palette.lineStrong,
  tertiaryColor: palette.page,
  lineColor: palette.greenMid,
  textColor: palette.ink,
  clusterBkg: palette.surface,
  // The strong line, not the hairline: a group's edge has to survive on the
  // tinted surface it encloses, where the hairline all but disappears.
  clusterBorder: palette.lineStrong,
  edgeLabelBackground: palette.raised,
  titleColor: palette.ink,
  fontFamily: DIAGRAM_FONT,
  fontSize: '16px',
});

/**
 * The page's own sans stack. Left unset, mermaid draws every label in Trebuchet
 * MS, so a diagram arrived in a different typeface from the page around it.
 * Kept as a literal because mmdc reads it from a JSON config, where a CSS
 * variable cannot reach.
 */
const DIAGRAM_FONT =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, sans-serif';

/**
 * Geometry mermaid's theme variables cannot express: hairline strokes to match
 * the page's rules, the page's corner radii, and a heavier cluster title so a
 * group reads as a heading over its members. Colour stays in the variables.
 */
const DIAGRAM_CSS = [
  '.node rect, .node polygon, .node circle, .node path { stroke-width: 1.5px; }',
  '.node rect { rx: 6px; ry: 6px; }',
  '.node .nodeLabel, .node text { font-weight: 500; }',
  '.cluster rect { rx: 10px; ry: 10px; stroke-width: 1.25px; }',
  '.cluster-label .nodeLabel, .cluster-label text { font-weight: 650; }',
  '.flowchart-link, .edgePath .path, .messageLine0, .messageLine1 { stroke-width: 1.75px; }',
  '.edgeLabel, .edgeLabel p { font-size: 14px; font-weight: 500; }',
  '.actor { stroke-width: 1.5px; rx: 6px; ry: 6px; }',
].join(' ');

/** Layout shared by the static and the client-side renderer. */
const DIAGRAM_LAYOUT = {
  // Tight spacing and a narrow wrap keep a diagram compact, and a compact
  // diagram is scaled down less to fit its column, so its labels stay larger.
  flowchart: { curve: 'basis', useMaxWidth: true, nodeSpacing: 28, rankSpacing: 40, padding: 12, wrappingWidth: 170 },
  sequence: { useMaxWidth: true, actorMargin: 56, messageMargin: 40 },
  er: { useMaxWidth: true },
};

export const MERMAID_LIGHT_VARIABLES = mermaidVariables(PALETTE);
export const MERMAID_DARK_VARIABLES = mermaidVariables(DARK_PALETTE);

/** The whole mermaid config for one theme, as mmdc and the browser both take it. */
export const mermaidConfig = (themeVariables) => ({
  theme: 'base',
  themeVariables,
  themeCSS: DIAGRAM_CSS,
  fontFamily: DIAGRAM_FONT,
  ...DIAGRAM_LAYOUT,
});

const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
const PLACEHOLDER_PREFIX = 'COMPREHEND-MERMAID';

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const exists = (path) => access(path, constants.R_OK).then(() => true, () => false);

/** Collects mermaid sources during the synchronous markdown pass. */
export function createMermaidCollector() {
  const blocks = [];
  return {
    blocks,
    /** Emits an HTML comment placeholder substituted once async rendering finishes. */
    render(text, attrs = {}) {
      blocks.push({ text, attrs });
      return `<!--${PLACEHOLDER_PREFIX}:${blocks.length - 1}-->`;
    },
  };
}

export const mermaidPlaceholderPattern = new RegExp(`<!--${PLACEHOLDER_PREFIX}:(\\d+)-->`, 'g');

async function which(binary) {
  return new Promise((resolve) => {
    const probe = spawn(process.platform === 'win32' ? 'where' : 'command', process.platform === 'win32' ? [binary] : ['-v', binary], {
      shell: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let out = '';
    probe.stdout.on('data', (chunk) => { out += chunk; });
    probe.on('error', () => resolve(null));
    probe.on('close', (code) => resolve(code === 0 && out.trim() ? out.trim().split('\n')[0] : null));
  });
}

/**
 * @returns {Promise<{mode:'mmdc'|'js'|'code', binary?:string, vendor?:string, warnings:string[]}>}
 */
export async function resolveMermaidMode({ mode = 'auto', network = true, vendorFile, projectRoot = process.cwd() } = {}) {
  const warnings = [];
  const localBin = join(projectRoot, 'node_modules', '.bin', 'mmdc');
  const findBinary = async () => ((await exists(localBin)) ? localBin : await which('mmdc'));
  const vendor = vendorFile && (await exists(vendorFile)) ? vendorFile : null;

  if (mode === 'mmdc') {
    const binary = await findBinary();
    if (binary) return { mode: 'mmdc', binary, warnings };
    warnings.push('mermaid: --mermaid mmdc requested but mmdc was not found; falling back to client-side rendering.');
    mode = 'auto';
  }

  if (mode === 'js') {
    if (vendor) return { mode: 'js', vendor, warnings };
    if (network) return { mode: 'js', warnings };
    warnings.push('mermaid: --mermaid js with --no-network needs a vendored mermaid build; falling back to source blocks.');
    return { mode: 'code', warnings };
  }

  if (mode === 'code') return { mode: 'code', warnings };

  // auto: best available, in descending fidelity.
  const binary = await findBinary();
  if (binary) return { mode: 'mmdc', binary, warnings };
  if (vendor) return { mode: 'js', vendor, warnings };
  if (network) {
    warnings.push(
      'mermaid: rendering diagrams in the browser from a CDN. For self-contained, print-ready SVG run `npm i -g @mermaid-js/mermaid-cli` (mmdc), or vendor mermaid — see renderer/vendor/README.md.',
    );
    return { mode: 'js', warnings };
  }
  warnings.push('mermaid: no mmdc, no vendored build, and --no-network — diagrams are shown as source.');
  return { mode: 'code', warnings };
}

function runMmdc(binary, args) {
  return new Promise((resolve) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => resolve({ ok: false, stderr: error.message }));
    child.on('close', (code) => resolve({ ok: code === 0, stderr }));
  });
}

/**
 * The smallest scale a diagram may be drawn at. Labels are set at 16px, so
 * this floor keeps them above 11px on screen. A diagram too wide to fit at that
 * scale scrolls sideways inside its figure instead of shrinking further: text
 * a reader has to squint at has not been shown to them.
 */
const MIN_DIAGRAM_SCALE = 0.7;

/**
 * Strip the fixed width/height mmdc bakes in so the SVG scales to its column,
 * down to MIN_DIAGRAM_SCALE and up to its natural size, never beyond either.
 */
function makeResponsive(svg) {
  return svg
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<svg([^>]*)>/i, (match, attrs) => {
      let next = attrs
        .replace(/\swidth="[^"]*"/i, '')
        .replace(/\sheight="[^"]*"/i, '')
        .replace(/\sstyle="[^"]*"/i, '');
      if (!/preserveAspectRatio=/i.test(next)) next += ' preserveAspectRatio="xMidYMid meet"';
      const natural = Number(/viewBox="[\d.+-]+[\s,]+[\d.+-]+[\s,]+([\d.]+)/i.exec(next)?.[1]);
      const bounds = Number.isFinite(natural) && natural > 0
        ? `width:100%;min-width:${Math.round(natural * MIN_DIAGRAM_SCALE)}px;max-width:${Math.round(natural)}px;`
        : 'max-width:100%;';
      return `<svg${next} style="${bounds}height:auto">`;
    })
    .trim();
}

function figure(inner, { caption, source, variant }) {
  return (
    `<figure class="diagram"${variant ? ` data-variant="${variant}"` : ''}>` +
    `<button class="diagram-expand" type="button" data-expand aria-label="Expand diagram">Expand</button>` +
    `<div class="diagram-scroll">${inner}</div>` +
    (caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '') +
    (source
      ? `<details class="diagram-source"><summary>Diagram source</summary><pre><code>${escapeHtml(source)}</code></pre></details>`
      : '') +
    `</figure>`
  );
}

/**
 * Render collected diagrams and return the HTML to substitute for each
 * placeholder, plus any `<head>`/end-of-body additions the chosen mode needs.
 *
 * @returns {Promise<{htmls:string[], bodyScript:string, mode:string, warnings:string[], rendered:number}>}
 */
// The source is not repeated under the figure by default. The markdown beside
// the page is canonical and holds every diagram's source; a disclosure under
// each picture was one more thing between the reader and the next paragraph.
export async function renderMermaidBlocks(blocks, resolved, { includeSource = false } = {}) {
  const warnings = [...(resolved.warnings ?? [])];
  if (!blocks.length) return { htmls: [], bodyScript: '', mode: resolved.mode, warnings, rendered: 0 };

  if (resolved.mode === 'mmdc') {
    const dir = await mkdtemp(join(tmpdir(), 'comprehend-mermaid-'));
    const configPath = join(dir, 'mermaid-config.json');
    try {
      const darkConfigPath = join(dir, 'mermaid-config-dark.json');
      await writeFile(configPath, JSON.stringify(mermaidConfig(MERMAID_LIGHT_VARIABLES)), 'utf8');
      await writeFile(darkConfigPath, JSON.stringify(mermaidConfig(MERMAID_DARK_VARIABLES)), 'utf8');
      const htmls = [];
      let rendered = 0;
      for (const [index, block] of blocks.entries()) {
        const input = join(dir, `d${index}.mmd`);
        await writeFile(input, block.text, 'utf8');

        const variants = {};
        for (const [key, config] of [['light', configPath], ['dark', darkConfigPath]]) {
          const output = join(dir, `d${index}-${key}.svg`);
          // Both variants draw their ramp from a config file. `base` is a real
          // mermaid theme but NOT an accepted `mmdc -t` choice (default,
          // forest, dark, neutral only), so it is declared in the config and
          // no -t is passed at all; passing both fails every render.
          // Every SVG needs its own id. Mermaid defaults to `my-svg` and scopes
          // its whole stylesheet as `#my-svg .cluster rect {...}`, so inlining
          // several into one page makes every rule match every diagram and the
          // last block in the document wins. That is invisible while the
          // variants agree and paints the light diagrams dark the moment they
          // do not.
          const args = ['-i', input, '-o', output, '-b', 'transparent', '--quiet', '-c', config,
            '-I', `comprehend-d${index}-${key}`];
          const result = await runMmdc(resolved.binary, args);
          if (result.ok && (await exists(output))) variants[key] = makeResponsive(await readFile(output, 'utf8'));
          else if (result.stderr) warnings.push(`mermaid: mmdc failed on diagram ${index + 1} (${key}): ${result.stderr.trim().split('\n')[0]}`);
        }

        if (variants.light || variants.dark) {
          rendered += 1;
          const light = variants.light ?? variants.dark;
          const dark = variants.dark ?? variants.light;
          htmls.push(
            figure(
              `<div class="svg-light">${light}</div><div class="svg-dark">${dark}</div>`,
              { caption: block.attrs.title ?? block.attrs.caption, source: includeSource ? block.text : null, variant: 'static' },
            ),
          );
        } else {
          // A diagram mermaid itself rejects is a content bug: show the source
          // rather than an empty frame, so the author can see what broke.
          htmls.push(figure(`<pre class="mermaid-fallback"><code>${escapeHtml(block.text)}</code></pre>`, { caption: block.attrs.title }));
        }
      }
      return { htmls, bodyScript: '', mode: 'mmdc', warnings, rendered };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  if (resolved.mode === 'js') {
    const htmls = blocks.map((block, index) =>
      figure(`<div class="mermaid" data-mermaid-index="${index}"><pre class="mermaid-src">${escapeHtml(block.text)}</pre></div>`, {
        caption: block.attrs.title ?? block.attrs.caption,
        source: null,
      }),
    );
    const vendorSource = resolved.vendor ? await readFile(resolved.vendor, 'utf8') : null;
    return { htmls, bodyScript: mermaidClientScript(vendorSource), mode: 'js', warnings, rendered: blocks.length };
  }

  const htmls = blocks.map((block) =>
    figure(`<pre class="mermaid-fallback"><code>${escapeHtml(block.text)}</code></pre>`, {
      caption: block.attrs.title ?? block.attrs.caption,
    }),
  );
  return { htmls, bodyScript: '', mode: 'code', warnings, rendered: 0 };
}

/**
 * Client-side renderer. Re-draws on theme change (mermaid bakes colours into
 * the SVG it emits, so a theme switch genuinely requires a re-render) and keeps
 * the source in the DOM so a failed load still shows the diagram's content.
 */
function mermaidClientScript(vendorSource) {
  const loader = vendorSource
    ? `${vendorSource}\nconst mermaid = window.mermaid;`
    : `const mermaid = (await import(${JSON.stringify(MERMAID_CDN)})).default;`;

  return `<script type="module">
(async () => {
  const LIGHT_VARS = ${JSON.stringify(MERMAID_LIGHT_VARIABLES)};
  const DARK_VARS = ${JSON.stringify(MERMAID_DARK_VARIABLES)};
  const DIAGRAM_CSS = ${JSON.stringify(DIAGRAM_CSS)};
  const DIAGRAM_LAYOUT = ${JSON.stringify(DIAGRAM_LAYOUT)};
  const nodes = [...document.querySelectorAll('.mermaid[data-mermaid-index]')];
  if (!nodes.length) return;
  const sources = nodes.map((node) => node.querySelector('.mermaid-src')?.textContent ?? '');
  try {
    ${loader}
    const isDark = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'dark') return true;
      if (attr === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    };
    const draw = async () => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        // Both themes use mermaid's 'base' theme so the shared ramps apply;
        // mermaid's own 'dark' derives from a mid-grey background and lands
        // grey clusters and edge-label chips on a near-black page.
        theme: 'base',
        themeVariables: isDark() ? DARK_VARS : LIGHT_VARS,
        themeCSS: DIAGRAM_CSS,
        fontFamily: getComputedStyle(document.body).getPropertyValue('--font-sans') || 'inherit',
        ...DIAGRAM_LAYOUT,
      });
      for (const [index, node] of nodes.entries()) {
        try {
          const { svg } = await mermaid.render('comprehend-diagram-' + index + '-' + Date.now().toString(36), sources[index]);
          node.innerHTML = svg;
        } catch (error) {
          node.innerHTML = '<pre class="mermaid-fallback"><code></code></pre>';
          node.querySelector('code').textContent = sources[index];
          console.warn('[comprehend] mermaid render failed for diagram ' + (index + 1), error);
        }
      }
    };
    await draw();
    window.comprehend = window.comprehend || {};
    window.comprehend.onThemeChange = () => { draw(); };
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (!document.documentElement.getAttribute('data-theme')) draw();
    });
  } catch (error) {
    console.warn('[comprehend] mermaid unavailable; diagrams remain as source text.', error);
    for (const node of nodes) node.classList.add('mermaid-unrendered');
  }
})();
</script>`;
}
