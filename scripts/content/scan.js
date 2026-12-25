// Lists every bilingual text pair written in the code. A pair is two neighbouring string
// literals, English then Georgian. Georgian text outside a pair is reported as a leftover.
import { readFileSync } from 'node:fs';

const georgian = /[\u10a0-\u10ff\u1c90-\u1cbf]/;

// A small tokenizer: strings, templates (with nested code), comments and everything else.
export function tokenize(source) {
  const tokens = [];
  let i = 0;
  let line = 1;
  const push = (type, value, extra) => tokens.push({ type, value, line, ...extra });
  function template() {
    // Called just after the opening backtick. Records nested expressions as their own tokens.
    const start = line;
    let text = '';
    let dynamic = false;
    const inner = [];
    while (i < source.length && source[i] !== '`') {
      if (source[i] === '\\') {
        text += unescape_(source.slice(i, i + 2));
        i += 2;
      } else if (source[i] === '$' && source[i + 1] === '{') {
        dynamic = true;
        i += 2;
        const before = tokens.length;
        code('}');
        inner.push(...tokens.splice(before));
        i++;
        text += '\u0000';
      } else {
        if (source[i] === '\n') line++;
        text += source[i++];
      }
    }
    i++;
    tokens.push({ type: 'string', value: text, dynamic, line: start });
    // Nested expressions are independent of the surrounding call.
    tokens.push({ type: 'break', value: '`', line });
    tokens.push(...inner, { type: 'break', value: '`', line });
  }
  function code(end) {
    let depth = 0;
    while (i < source.length) {
      const c = source[i];
      if (end && c === end && depth === 0) return;
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && source[i + 1] === '/') { while (i < source.length && source[i] !== '\n') i++; continue; }
      if (c === '/' && source[i + 1] === '*') {
        const stop = source.indexOf('*/', i + 2) + 2;
        line += source.slice(i, stop).split('\n').length - 1;
        i = stop;
        continue;
      }
      if (c === '/' && regexAllowed()) {
        let inClass = false;
        i++;
        while (source[i] !== '/' || inClass) {
          if (source[i] === '\\') i++;
          else if (source[i] === '[') inClass = true;
          else if (source[i] === ']') inClass = false;
          i++;
        }
        i++;
        while (/[a-z]/.test(source[i] || '')) i++;
        push('regex', '');
        continue;
      }
      if (c === "'" || c === '"') {
        let text = '';
        i++;
        while (source[i] !== c) {
          if (source[i] === '\\') {
            const wide = source.slice(i).match(/^\\u([0-9a-fA-F]{4})/);
            if (wide) { text += String.fromCharCode(parseInt(wide[1], 16)); i += 6; continue; }
            text += unescape_(source.slice(i, i + 2));
            i += 2;
          } else text += source[i++];
        }
        i++;
        push('string', text);
        continue;
      }
      if (c === '`') { i++; template(); continue; }
      const word = source.slice(i).match(/^[\w$]+/);
      if (word) { push('word', word[0]); i += word[0].length; continue; }
      if (c === '{') depth++;
      if (c === '}') depth--;
      push('mark', c);
      i++;
    }
  }
  function regexAllowed() {
    const last = tokens.at(-1);
    if (!last) return true;
    if (last.type === 'word') return /^(return|typeof|case|in|of)$/.test(last.value);
    return last.type === 'mark' && !/[)\]}]/.test(last.value);
  }
  code();
  return tokens;
}
const unescape_ = (pair) => ({ n: '\n', t: '\t', r: '\r', 0: '\0' })[pair[1]] ?? pair[1];

export function scanSource(source) {
  const tokens = tokenize(source);
  const pairs = [];
  const problems = [];
  const used = new Set();
  tokens.forEach((token, n) => {
    if (token.type !== 'string') return;
    const next = tokens[n + 1]?.type === 'break' ? null : tokens[n + 1];
    const second = next?.value === ',' && next.type === 'mark' ? tokens[n + 2] : null;
    if (second?.type !== 'string' || georgian.test(token.value)) return;
    const called = tokens[n - 1]?.value === '(' && ['t', 'l', 'say'].includes(tokens[n - 2]?.value);
    if (!called && !georgian.test(second.value)) return;
    if (token.dynamic || second.dynamic) return problems.push({ line: token.line, text: token.value });
    pairs.push({ en: token.value, ka: second.value, line: token.line });
    used.add(second);
  });
  for (const token of tokens)
    if (token.type === 'string' && georgian.test(token.value) && !used.has(token))
      problems.push({ line: token.line, text: token.value });
  return { pairs, problems };
}

export const scanFile = (file) => scanSource(readFileSync(file, 'utf8'));
