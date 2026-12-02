/**
 * Dependency-free syntax highlighting.
 *
 * A grammar-based highlighter is the wrong trade here: documentation code
 * blocks are short, and the reader needs *structural* contrast — comment vs
 * string vs keyword vs literal — far more than semantic precision. So this is
 * one ordered-alternation scanner per language, composed from a small set of
 * lexical traits. Comment syntax is per-language on purpose: a global `--`
 * comment rule would swallow the rest of the line after `i--` in JavaScript.
 */

const KEYWORDS = {
  js: 'as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield',
  ts: 'abstract any as asserts async await boolean break case catch class const continue declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let namespace never new number of private protected public readonly return satisfies set static string super switch symbol this throw try type typeof undefined unique unknown var void while yield',
  python: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield None True False self',
  bash: 'if then else elif fi for while until do done case esac in function return local export readonly declare set unset source alias exit trap shift eval',
  sql: 'select from where group by having order limit offset insert into values update set delete create table alter drop index view join left right inner outer full on as and or not null distinct union all with returning primary key foreign references default cascade',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false',
  rust: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public record return sealed short static super switch synchronized this throw throws try var void volatile while',
  css: 'and important media supports keyframes import from to not only screen print',
  yaml: 'true false null yes no on off',
  json: 'true false null',
  toml: 'true false',
};

const ALIASES = {
  javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js', node: 'js',
  typescript: 'ts', tsx: 'ts',
  py: 'python', py3: 'python',
  sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', terminal: 'bash',
  yml: 'yaml',
  golang: 'go',
  rs: 'rust',
  postgres: 'sql', postgresql: 'sql', mysql: 'sql', sqlite: 'sql',
  html: 'markup', xml: 'markup', svg: 'markup', vue: 'markup',
  md: 'markdown', mdx: 'markdown',
  patch: 'diff',
  kotlin: 'java', kt: 'java', scala: 'java', cs: 'java', csharp: 'java', 'c#': 'java',
  c: 'java', cpp: 'java', 'c++': 'java', h: 'java', hpp: 'java',
  ini: 'toml', conf: 'toml', cfg: 'toml', properties: 'toml',
  dockerfile: 'bash', docker: 'bash', make: 'bash', makefile: 'bash', gitignore: 'bash',
  rb: 'ruby',
};

/** Which comment lexemes each language actually has. */
const COMMENT_TRAITS = {
  js: ['slashes', 'block'], ts: ['slashes', 'block'], go: ['slashes', 'block'],
  rust: ['slashes', 'block'], java: ['slashes', 'block'], css: ['block'],
  python: ['hash', 'triple'], bash: ['hash'], yaml: ['hash'], toml: ['hash'],
  ruby: ['hash'], sql: ['dashes', 'block'], graphql: ['hash'],
};

const COMMENT_SOURCES = {
  slashes: '\\/\\/[^\\n]*',
  block: '\\/\\*[\\s\\S]*?\\*\\/',
  hash: '(?:^|(?<=\\s))#[^\\n]*',
  dashes: '--[^\\n]*',
  triple: '"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls, text) => `<span class="tok-${cls}">${esc(text)}</span>`;

export function normalizeLang(lang) {
  if (!lang) return '';
  const key = String(lang).trim().toLowerCase();
  return ALIASES[key] ?? key;
}

/** Line-oriented languages read better with whole-line classes. */
function highlightDiff(code) {
  return code
    .split('\n')
    .map((line) => {
      if (/^(\+\+\+|---|diff |index |@@)/.test(line)) return span('meta', line);
      if (line.startsWith('+')) return span('ins', line);
      if (line.startsWith('-')) return span('del', line);
      return esc(line);
    })
    .join('\n');
}

function highlightMarkdown(code) {
  return code
    .split('\n')
    .map((line) => {
      if (/^#{1,6}\s/.test(line)) return span('keyword', line);
      if (/^\s*```/.test(line)) return span('meta', line);
      if (/^\s*>/.test(line)) return span('comment', line);
      const bullet = line.match(/^(\s*(?:[-*+]|\d+\.)\s)([\s\S]*)$/);
      if (bullet) return span('punct', bullet[1]) + esc(bullet[2]);
      return esc(line);
    })
    .join('\n');
}

/**
 * Config formats (`yaml`, `json`, `toml`) are highlighted line-wise rather than
 * by the token scanner: in a config file the *key* is the structure, and a
 * generic scanner spends its contrast budget on colons and braces instead.
 */
function highlightConfig(code, kind) {
  const wrap = (cls, text) => `<span class="tok-${cls}">${text}</span>`;
  const value = (text) =>
    esc(text).replace(
      /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(true|false|null|yes|no|on|off)\b|(\b\d[\d_]*(?:\.\d+)*\b)/g,
      (m, str, bool) => wrap(str ? 'string' : bool ? 'keyword' : 'number', m),
    );

  return code
    .split('\n')
    .map((line) => {
      const comment = line.match(/^(\s*)(#.*)$/);
      if (comment) return esc(comment[1]) + span('comment', comment[2]);
      if (/^\s*\[.*\]\s*$/.test(line)) return span('type', line);

      // The leading-brace allowance is what makes single-line JSON (`{"a": 1}`)
      // highlight the same way as the pretty-printed form.
      const pair = line.match(/^(\s*[{[,]*\s*(?:-\s+)?)("(?:[^"]*)"|[\w.$-]+)(\s*[:=]\s*)([\s\S]*)$/);
      if (pair) return esc(pair[1]) + span('attr', pair[2]) + span('punct', pair[3]) + value(pair[4]);

      const bullet = line.match(/^(\s*-\s+)([\s\S]*)$/);
      if (bullet) return span('punct', bullet[1]) + value(bullet[2]);
      return value(line);
    })
    .join('\n');
}

const STRING_SRC = '`(?:\\\\.|[^`\\\\])*`|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'';
const NUMBER_SRC = '\\b0[xXbBoO][0-9a-fA-F_]+\\b|\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b';
const FUNCTION_SRC = '\\b[A-Za-z_$][\\w$]*(?=\\s*\\()';
const WORD_SRC = '[A-Za-z_$@][\\w$-]*';
const PUNCT_SRC = '[{}\\[\\]()<>;:,.=+\\-*/%!&|^~?]';

const MARKUP_RULES = [
  ['comment', '<!--[\\s\\S]*?-->'],
  ['meta', '<[?!][^>]*>'],
  ['tag', '<\\/?[a-zA-Z][\\w:.-]*'],
  ['string', '"[^"]*"|\'[^\']*\''],
  ['attr', '[a-zA-Z_:][-\\w:.]*(?==)'],
  ['punct', '[/>]'],
];

const SCANNERS = new Map();

function scannerFor(lang) {
  if (SCANNERS.has(lang)) return SCANNERS.get(lang);

  const rules =
    lang === 'markup'
      ? MARKUP_RULES
      : [
          ...(COMMENT_TRAITS[lang] ?? []).map((trait) => ['comment', COMMENT_SOURCES[trait]]),
          ['string', STRING_SRC],
          ['number', NUMBER_SRC],
          ['function', FUNCTION_SRC],
          ['word', WORD_SRC],
          ['punct', PUNCT_SRC],
        ];

  const entry = { rules, re: new RegExp(rules.map(([, src]) => `(${src})`).join('|'), 'g') };
  SCANNERS.set(lang, entry);
  return entry;
}

/**
 * @param {string} code raw source text
 * @param {string} lang language hint from the fence info string
 * @returns {string} HTML with `tok-*` spans (contents already escaped)
 */
export function highlight(code, lang) {
  const kind = normalizeLang(lang);
  if (!kind || kind === 'text' || kind === 'plain' || kind === 'txt' || kind === 'mermaid') return esc(code);
  if (kind === 'diff') return highlightDiff(code);
  if (kind === 'markdown') return highlightMarkdown(code);
  if (kind === 'yaml' || kind === 'json' || kind === 'toml') return highlightConfig(code, kind);

  // An unrecognised language has no keyword set, so the scanner could only
  // colour punctuation and numbers — visual noise that implies a knowledge the
  // highlighter does not have. Escape it and leave it alone.
  if (kind !== 'markup' && !KEYWORDS[kind] && !COMMENT_TRAITS[kind]) return esc(code);

  const { rules, re } = scannerFor(kind);
  const keywords = new Set((KEYWORDS[kind] ?? '').split(' ').filter(Boolean));

  let out = '';
  let last = 0;
  re.lastIndex = 0;
  for (let m; (m = re.exec(code)); ) {
    if (m.index > last) out += esc(code.slice(last, m.index));
    const groupIndex = m.slice(1).findIndex((g) => g !== undefined);
    let cls = rules[groupIndex][0];
    const text = m[0];
    if (cls === 'word') {
      if (keywords.has(text)) cls = 'keyword';
      else if (/^[@$]/.test(text)) cls = 'meta';
      else if (/^[A-Z][A-Za-z0-9]/.test(text)) cls = 'type';
      else cls = null;
    }
    out += cls ? span(cls, text) : esc(text);
    last = m.index + text.length;
    if (re.lastIndex === m.index) re.lastIndex += 1; // guard against zero-width matches
  }
  out += esc(code.slice(last));
  return out;
}
