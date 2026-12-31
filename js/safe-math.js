/**
 * LabTouch — Safe Mathematical Expression Evaluator (ZERO eval / new Function)
 * Supports:
 * - compileMathExpression(expr)           -> (x) => number
 * - compileNamedExpression(expr, names)   -> (vars) => number
 *
 * Operators: + - * / ^ % unary +/-, comparisons (< <= > >= == !=), ternary (? :)
 * Functions: sin, cos, tan, sqrt, abs, log (base 10), ln, exp, min, max, round, floor, ceil, clamp, pow
 * Constants: pi, e, true (1), false (0)
 */

const FUNCS = {
  sin: (a) => Math.sin(a),
  cos: (a) => Math.cos(a),
  tan: (a) => Math.tan(a),
  sqrt: (a) => (a < 0 ? NaN : Math.sqrt(a)),
  abs: (a) => Math.abs(a),
  log: (a) => (a <= 0 ? NaN : Math.log10(a)),
  ln: (a) => (a <= 0 ? NaN : Math.log(a)),
  exp: (a) => Math.exp(a),
  round: (a, d = 0) => {
    const factor = Math.pow(10, Math.max(0, Math.min(6, Math.round(d))));
    return Math.round(a * factor) / factor;
  },
  floor: (a) => Math.floor(a),
  ceil: (a) => Math.ceil(a),
  min: (...args) => (args.length ? Math.min(...args) : NaN),
  max: (...args) => (args.length ? Math.max(...args) : NaN),
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  pow: (b, e) => Math.pow(b, e),
};

const BLOCKED_IDENTIFIERS = new Set([
  'window',
  'document',
  'global',
  'globalthis',
  'process',
  'eval',
  'function',
  'constructor',
  '__proto__',
  'prototype',
  'import',
  'require',
  'fetch',
]);

function tokenize(expr, allowNamedVars = false) {
  const s = String(expr || '')
    .trim()
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  const tokens = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < s.length && /[0-9.]/.test(s[i])) num += s[i++];
      const val = Number(num);
      if (!Number.isFinite(val)) return null;
      tokens.push({ t: 'num', v: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) id += s[i++];
      if (BLOCKED_IDENTIFIERS.has(id.toLowerCase())) return null;
      tokens.push({ t: 'id', v: allowNamedVars ? id : id.toLowerCase() });
      continue;
    }
    // Two-character comparison ops
    const two = s.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      tokens.push({ t: 'op', v: two });
      i += 2;
      continue;
    }
    if ('+-*/^%(),<>?:'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    return null;
  }

  // Insert implicit multiplication only for safe math forms (e.g. 2x -> 2*x, 2(x+1) -> 2*(x+1))
  const out = [];
  for (let j = 0; j < tokens.length; j++) {
    const cur = tokens[j];
    const prev = out[out.length - 1];
    if (prev) {
      const prevIsVal =
        prev.t === 'num' ||
        (!allowNamedVars && prev.t === 'id' && !(prev.v in FUNCS)) ||
        (prev.t === 'op' && prev.v === ')');
      const curStartsVal =
        cur.t === 'num' || cur.t === 'id' || (cur.t === 'op' && cur.v === '(');
      if (prevIsVal && curStartsVal && !allowNamedVars) {
        out.push({ t: 'op', v: '*' });
      } else if (prev.t === 'num' && (cur.t === 'id' || (cur.t === 'op' && cur.v === '('))) {
        out.push({ t: 'op', v: '*' });
      }
    }
    out.push(cur);
  }
  return out;
}

export function compileNamedExpression(expr, allowedVarNames = []) {
  const tokens = tokenize(expr, true);
  if (!tokens || tokens.length === 0) return null;
  const allowedSet = new Set(allowedVarNames.map((n) => String(n)));

  // Reject unknown identifiers immediately at compile time
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.t !== 'id') continue;
    const lower = tok.v.toLowerCase();
    const isFuncCall = lower in FUNCS && tokens[idx + 1]?.t === 'op' && tokens[idx + 1]?.v === '(';
    if (isFuncCall) continue;
    if (lower === 'pi' || lower === 'e' || lower === 'true' || lower === 'false') continue;
    if (allowedSet.size > 0 && !allowedSet.has(tok.v) && !allowedSet.has(lower)) {
      return null;
    }
  }

  return (vars = {}) => {
    let pos = 0;
    const peek = () => tokens[pos];
    const take = () => tokens[pos++];

    function parseTernary() {
      const cond = parseComparison();
      if (peek()?.t === 'op' && peek().v === '?') {
        take();
        const yesVal = parseTernary();
        if (peek()?.t !== 'op' || peek().v !== ':') return NaN;
        take();
        const noVal = parseTernary();
        return cond ? yesVal : noVal;
      }
      return cond;
    }

    function parseComparison() {
      let left = parseExpr();
      while (peek()?.t === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(peek().v)) {
        const op = take().v;
        const right = parseExpr();
        if (op === '<') left = left < right ? 1 : 0;
        else if (op === '<=') left = left <= right ? 1 : 0;
        else if (op === '>') left = left > right ? 1 : 0;
        else if (op === '>=') left = left >= right ? 1 : 0;
        else if (op === '==') left = Math.abs(left - right) < 1e-9 ? 1 : 0;
        else left = Math.abs(left - right) >= 1e-9 ? 1 : 0;
      }
      return left;
    }

    function parseExpr() {
      let left = parseTerm();
      while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = take().v;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/' || peek().v === '%')) {
        const op = take().v;
        const right = parsePower();
        if (op === '*') left *= right;
        else if (op === '/') left = right === 0 ? NaN : left / right;
        else left = right === 0 ? NaN : left % right;
      }
      return left;
    }

    function parsePower() {
      const base = parseUnary();
      if (peek()?.t === 'op' && peek().v === '^') {
        take();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = take().v;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) return NaN;
      if (tok.t === 'num') {
        take();
        return tok.v;
      }
      if (tok.t === 'id') {
        take();
        const lower = tok.v.toLowerCase();
        if (lower in FUNCS && peek()?.t === 'op' && peek().v === '(') {
          take();
          const args = [];
          if (!(peek()?.t === 'op' && peek().v === ')')) {
            args.push(parseTernary());
            while (peek()?.t === 'op' && peek().v === ',') {
              take();
              args.push(parseTernary());
            }
          }
          if (peek()?.t !== 'op' || peek().v !== ')') return NaN;
          take();
          return FUNCS[lower](...args);
        }
        if (lower === 'pi') return Math.PI;
        if (lower === 'e') return Math.E;
        if (lower === 'true') return 1;
        if (lower === 'false') return 0;
        const rawVal = Object.prototype.hasOwnProperty.call(vars, tok.v)
          ? vars[tok.v]
          : Object.prototype.hasOwnProperty.call(vars, lower)
            ? vars[lower]
            : undefined;
        if (typeof rawVal === 'boolean') return rawVal ? 1 : 0;
        if (typeof rawVal === 'number' && Number.isFinite(rawVal)) return rawVal;
        return NaN;
      }
      if (tok.t === 'op' && tok.v === '(') {
        take();
        const val = parseTernary();
        if (peek()?.t !== 'op' || peek().v !== ')') return NaN;
        take();
        return val;
      }
      return NaN;
    }

    const result = parseTernary();
    return pos === tokens.length && Number.isFinite(result) ? result : NaN;
  };
}

export function compileMathExpression(expr) {
  const tokens = tokenize(expr, false);
  if (!tokens || tokens.length === 0) return null;
  const compiled = compileNamedExpression(
    tokens.map((t) => t.v).join(' '),
    ['x'],
  );
  if (!compiled) return null;
  return (x) => compiled({ x });
}
