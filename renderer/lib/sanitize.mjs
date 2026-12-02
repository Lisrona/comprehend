/**
 * Allowlist-flavoured HTML/SVG scrubber for raw blocks embedded in markdown.
 *
 * Pages authored by `/comprehend` are self-produced, so this is a
 * belt-and-braces pass rather than a defence against hostile input: it removes
 * the constructs that can execute code or hijack page layout while leaving
 * everything a diagram or a table needs. It is a tag scanner, not a full HTML
 * parser — good enough for embedded fragments, not a substitute for a real
 * sanitiser on untrusted third-party HTML. `--trust-html` skips it entirely.
 *
 * Case is preserved throughout: SVG is an XML dialect where `viewBox`,
 * `linearGradient`, and `feGaussianBlur` are *not* interchangeable with their
 * lowercase spellings. Comparisons fold case; output never does.
 */

/** Elements removed together with everything inside them. */
const DROP_WITH_CONTENT = ['script', 'iframe', 'object', 'embed', 'form', 'noscript'];

/** Elements whose own markup is dropped but whose contents survive. */
const DROP_TAG_ONLY = new Set(['base', 'meta', 'link', 'html', 'head', 'body', 'input', 'textarea', 'select', 'button']);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'data', 'srcset']);
const SAFE_URL = /^(?:https?:|mailto:|tel:|#|\/|\.{0,2}\/|[\w.-]+[/#?]|[\w.-]+\.[a-z]{2,8}$)/i;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;

/** Control characters are stripped so they cannot smuggle a scheme past the checks. */
const stripCtrl = (s) => Array.from(s).filter((ch) => ch.codePointAt(0) > 31).join('');

const TAG_RE = /<!--[\s\S]*?-->|<[!?][^>]*>|<(\/?)([a-zA-Z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
const ATTR_RE = /([a-zA-Z_:][-\w:.]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;

function safeUrl(raw) {
  const value = stripCtrl(raw.trim());
  if (!value) return null;
  if (/^data:/i.test(value)) return SAFE_DATA_IMAGE.test(value) ? value : null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^(?:https?|mailto|tel):/i.test(value)) return null;
  return SAFE_URL.test(value) || !value.includes(':') ? value : null;
}

function scrubAttrs(raw) {
  const kept = [];
  for (const match of raw.matchAll(ATTR_RE)) {
    const name = match[1];
    const lower = name.toLowerCase();
    let value = match[2] ?? null;
    let quote = '"';
    if (value && (value[0] === '"' || value[0] === "'")) {
      quote = value[0];
      value = value.slice(1, -1);
    }
    if (lower.startsWith('on')) continue;
    if (lower === 'srcdoc' || lower === 'formaction') continue;
    if (URL_ATTRS.has(lower) && value != null) {
      const url = safeUrl(value);
      if (url == null) continue;
      value = url;
    }
    if (lower === 'style' && value && /expression\s*\(|url\s*\(\s*['"]?\s*javascript:/i.test(value)) continue;
    if (value == null) {
      kept.push(name);
    } else {
      const clean = stripCtrl(value).replaceAll(quote, quote === '"' ? '&quot;' : '&#39;');
      kept.push(`${name}=${quote}${clean}${quote}`);
    }
  }
  return kept.length ? ` ${kept.join(' ')}` : '';
}

/** Remove whole executable/embedding elements, including unclosed trailing ones. */
function dropElements(html) {
  let out = html;
  for (const tag of DROP_WITH_CONTENT) {
    out = out
      .replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '')
      .replace(new RegExp(`<${tag}\\b[\\s\\S]*$`, 'i'), '');
  }
  return dropProseStyle(out);
}

/**
 * `<style>` survives inside SVG (diagrams legitimately theme themselves) but a
 * style block in prose can restyle the whole page, so those go — declaration
 * text included, or the CSS would leak out as body copy.
 */
function dropProseStyle(html) {
  const svgRanges = [...html.matchAll(/<svg\b[\s\S]*?<\/svg\s*>/gi)].map((m) => [m.index, m.index + m[0].length]);
  const insideSvg = (idx) => svgRanges.some(([start, end]) => idx >= start && idx < end);
  return html
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, (match, idx) => (insideSvg(idx) ? match : ''))
    .replace(/<style\b[^>]*>[\s\S]*$/i, (match, idx) => (insideSvg(idx) ? match : ''));
}

/**
 * @param {string} html raw HTML fragment
 * @returns {string} scrubbed fragment
 */
export function sanitizeHtml(html) {
  let svgDepth = 0;

  return dropElements(html).replace(TAG_RE, (full, slash, tagName, attrs = '', selfSlash) => {
    if (tagName === undefined) return full.startsWith('<!--') ? full : '';

    const lower = tagName.toLowerCase();
    const closing = slash === '/';
    const selfClosing = selfSlash === '/';

    if (DROP_TAG_ONLY.has(lower)) return '';

    if (lower === 'svg') {
      if (closing) svgDepth = Math.max(0, svgDepth - 1);
      else if (!selfClosing) svgDepth += 1;
    }

    if (closing) return `</${tagName}>`;
    return `<${tagName}${scrubAttrs(attrs)}${selfClosing ? ' /' : ''}>`;
  });
}

/** Strip the XML prologue and DOCTYPE so an `.svg` file can be inlined. */
export function prepareInlineSvg(svgSource, { sanitize = true } = {}) {
  let svg = svgSource
    .replace(/^﻿/, '')
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .trim();
  if (sanitize) svg = sanitizeHtml(svg);
  return svg.trim();
}
