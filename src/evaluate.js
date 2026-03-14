/**
 * CSP-safe expression evaluator — recursive descent parser.
 * No eval() or new Function() used.
 *
 * @module evaluate
 */

import { isDevMode } from "./resolve.js";

/** Brand symbol used by @preact/signals-core to tag signal instances. */
const BRAND = Symbol.for("preact-signals");

/** @param {*} v @returns {boolean} */
function isSignal(v) { return v != null && v.brand === BRAND; }

/**
 * @typedef {Object} Token
 * @property {number} type  — Token type (TOK enum value).
 * @property {*}      value — Token value.
 * @property {number} pos   — Position in source string.
 */

/**
 * @typedef {Object} Ref
 * @property {function(): *} get       — Get the current value.
 * @property {function(*): void} [set] — Set a new value (optional).
 */

// ---- Tokenizer ----

const TOK = {
  NUM: 1, STR: 2, ID: 3, OP: 4, PUNC: 5, END: 6, TMPL: 7
};

const _tokenCache = new Map();

/**
 * Tokenize an expression string into an array of tokens.
 * Results are cached per expression string for performance.
 *
 * @param {string} expr
 * @returns {Token[]}
 */
function tokenize(expr) {
  let cached = _tokenCache.get(expr);
  if (cached) return cached;

  const tokens = [];
  let i = 0;
  const len = expr.length;

  while (i < len) {
    const ch = expr[i];

    // Whitespace — skip
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") { i++; continue; }

    // Numbers (integer and decimal)
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < len && expr[i + 1] >= "0" && expr[i + 1] <= "9")) {
      let num = "";
      while (i < len && ((expr[i] >= "0" && expr[i] <= "9") || expr[i] === ".")) {
        num += expr[i++];
      }
      tokens.push({ type: TOK.NUM, value: Number(num), pos: i });
      continue;
    }

    // Strings (single or double quoted)
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let str = "";
      i++; // skip opening quote
      while (i < len && expr[i] !== quote) {
        if (expr[i] === "\\" && i + 1 < len) { str += expr[++i]; }
        else { str += expr[i]; }
        i++;
      }
      i++; // skip closing quote
      tokens.push({ type: TOK.STR, value: str, pos: i });
      continue;
    }

    // Identifiers and keywords (true, false, null, undefined)
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_" || ch === "$") {
      let id = "";
      while (i < len && ((expr[i] >= "a" && expr[i] <= "z") || (expr[i] >= "A" && expr[i] <= "Z") ||
             (expr[i] >= "0" && expr[i] <= "9") || expr[i] === "_" || expr[i] === "$")) {
        id += expr[i++];
      }
      tokens.push({ type: TOK.ID, value: id, pos: i });
      continue;
    }

    // Template literal: `text ${expr} text`
    if (ch === "`") {
      i++; // skip opening backtick
      const parts = [];
      let lit = "";
      while (i < len && expr[i] !== "`") {
        if (expr[i] === "$" && i + 1 < len && expr[i + 1] === "{") {
          i += 2; // skip ${
          let exprSrc = "", depth = 1;
          while (i < len && depth > 0) {
            if (expr[i] === "{") depth++;
            else if (expr[i] === "}") { depth--; if (depth === 0) { i++; break; } }
            exprSrc += expr[i++];
          }
          parts.push({ lit, exprSrc });
          lit = "";
        } else if (expr[i] === "\\" && i + 1 < len) {
          lit += expr[++i]; i++;
        } else {
          lit += expr[i++];
        }
      }
      if (i < len) i++; // skip closing backtick
      parts.push({ lit, exprSrc: null });
      tokens.push({ type: TOK.TMPL, value: parts, pos: i });
      continue;
    }

    // Multi-char operators: ===, !==, ..., ==, !=, >=, <=, &&, ||, ++, --, =>
    const two = expr.slice(i, i + 3);
    if (two === "===" || two === "!==") {
      tokens.push({ type: TOK.OP, value: two, pos: i + 3 }); i += 3; continue;
    }
    if (two === "...") {
      tokens.push({ type: TOK.PUNC, value: "...", pos: i + 3 }); i += 3; continue;
    }
    const dbl = expr.slice(i, i + 2);
    if (dbl === "==" || dbl === "!=" || dbl === ">=" || dbl === "<=" ||
        dbl === "&&" || dbl === "||" || dbl === "++" || dbl === "--" || dbl === "=>") {
      tokens.push({ type: TOK.OP, value: dbl, pos: i + 2 }); i += 2; continue;
    }

    // Single-char operators and punctuation
    if ("+-*/%><=!".includes(ch)) {
      tokens.push({ type: TOK.OP, value: ch, pos: i + 1 }); i++; continue;
    }
    if ("()[]{}.,?:".includes(ch)) {
      tokens.push({ type: TOK.PUNC, value: ch, pos: i + 1 }); i++; continue;
    }

    // Unknown character — skip
    i++;
  }

  tokens.push({ type: TOK.END, value: null, pos: i });
  _tokenCache.set(expr, tokens);
  return tokens;
}

// ---- Parser / Evaluator ----

/**
 * Evaluate an expression string against a scope object.
 * CSP-safe: uses a recursive descent parser, no eval() or new Function().
 *
 * @param {string} expr    — Expression to evaluate.
 * @param {object} scope   — Scope object whose enumerable keys are available.
 * @returns {*}            — Result of the expression.
 */
export function evaluate(expr, scope) {
  const tokens = tokenize(expr);
  let pos = 0;
  const end = tokens[tokens.length - 1]; // END token

  function peek() { return pos < tokens.length ? tokens[pos] : end; }
  function next() { return pos < tokens.length ? tokens[pos++] : end; }

  function expect(type, value) {
    const t = next();
    if (t.type !== type || (value !== undefined && t.value !== value)) {
      throw new Error(`Expected ${value || type} at pos ${t.pos} in "${expr}"`);
    }
    return t;
  }

  function is(type, value) {
    const t = peek();
    return t.type === type && (value === undefined || t.value === value);
  }

  // ---- Expression levels by precedence (low → high) ----

  function parseAssignment() {
    const ref = parseTernary();
    if (is(TOK.OP, "=")) {
      next();
      const val = parseAssignment();
      if (ref.set) ref.set(val.get());
      return { get: () => val.get() };
    }
    return ref;
  }

  function parseTernary() {
    const ref = parseOr();
    if (is(TOK.PUNC, "?")) {
      next();
      const consequent = parseAssignment();
      expect(TOK.PUNC, ":");
      const alternate = parseAssignment();
      const val = ref.get() ? consequent.get() : alternate.get();
      return { get: () => val };
    }
    return ref;
  }

  function parseOr() {
    let ref = parseAnd();
    while (is(TOK.OP, "||")) {
      next();
      const right = parseAnd();
      const val = ref.get() || right.get();
      ref = { get: () => val };
    }
    return ref;
  }

  function parseAnd() {
    let ref = parseEquality();
    while (is(TOK.OP, "&&")) {
      next();
      const right = parseEquality();
      const val = ref.get() && right.get();
      ref = { get: () => val };
    }
    return ref;
  }

  function parseEquality() {
    let ref = parseComparison();
    while (is(TOK.OP, "===") || is(TOK.OP, "!==") || is(TOK.OP, "==") || is(TOK.OP, "!=")) {
      const op = next().value;
      const right = parseComparison();
      const l = ref.get(), r = right.get();
      const val = op === "===" ? l === r : op === "!==" ? l !== r : op === "==" ? l == r : l != r;
      ref = { get: () => val };
    }
    return ref;
  }

  function parseComparison() {
    let ref = parseAddSub();
    while (is(TOK.OP, ">") || is(TOK.OP, "<") || is(TOK.OP, ">=") || is(TOK.OP, "<=")) {
      const op = next().value;
      const right = parseAddSub();
      const l = ref.get(), r = right.get();
      const val = op === ">" ? l > r : op === "<" ? l < r : op === ">=" ? l >= r : l <= r;
      ref = { get: () => val };
    }
    return ref;
  }

  function parseAddSub() {
    let ref = parseMulDiv();
    while (is(TOK.OP, "+") || is(TOK.OP, "-")) {
      const op = next().value;
      const right = parseMulDiv();
      const val = op === "+" ? ref.get() + right.get() : ref.get() - right.get();
      ref = { get: () => val };
    }
    return ref;
  }

  function parseMulDiv() {
    let ref = parseUnary();
    while (is(TOK.OP, "*") || is(TOK.OP, "/") || is(TOK.OP, "%")) {
      const op = next().value;
      const right = parseUnary();
      const l = ref.get(), r = right.get();
      const val = op === "*" ? l * r : op === "/" ? l / r : l % r;
      ref = { get: () => val };
    }
    return ref;
  }

  function parseUnary() {
    if (is(TOK.OP, "!")) {
      next();
      const ref = parseUnary();
      const val = !ref.get();
      return { get: () => val };
    }
    if (is(TOK.OP, "-")) {
      next();
      const ref = parseUnary();
      const val = -ref.get();
      return { get: () => val };
    }
    if (is(TOK.ID, "typeof")) {
      next();
      const ref = parseUnary();
      const val = typeof ref.get();
      return { get: () => val };
    }
    return parsePostfix();
  }

  // Skip tokens for an arrow function body without evaluating.
  // Stops before any unbalanced ) ] } or , at depth 0.
  function skipArrowBody() {
    let depth = 0;
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.type === TOK.END) break;
      if (depth === 0 && (t.value === ")" || t.value === "]" || t.value === "}" || t.value === ",")) break;
      if (t.value === "(" || t.value === "[" || t.value === "{") depth++;
      else if (t.value === ")" || t.value === "]" || t.value === "}") depth--;
      pos++;
    }
  }

  function parsePostfix() {
    let ref = parsePrimary();

    while (true) {
      if (is(TOK.PUNC, ".")) {
        next();
        const prop = next();
        const parentRef = ref;
        ref = makeMemberRef(parentRef, prop.value);
        continue;
      }

      if (is(TOK.PUNC, "[")) {
        next();
        const indexRef = parseAssignment();
        expect(TOK.PUNC, "]");
        const parentRef = ref;
        const idx = indexRef.get();
        ref = makeMemberRef(parentRef, idx);
        continue;
      }

      if (is(TOK.PUNC, "(")) {
        next();
        const args = [];
        const parseArg = () => {
          if (is(TOK.PUNC, "...")) {
            next();
            const iter = parseAssignment().get();
            if (iter != null) for (const v of iter) args.push(v);
          } else {
            args.push(parseAssignment().get());
          }
        };
        if (!is(TOK.PUNC, ")")) {
          parseArg();
          while (is(TOK.PUNC, ",")) {
            next();
            parseArg();
          }
        }
        expect(TOK.PUNC, ")");
        const fn = ref.get();
        const thisVal = typeof ref.parent === "function" ? ref.parent() : undefined;
        const val = typeof fn === "function" ? fn.call(thisVal, ...args) : undefined;
        ref = { get: () => val };
        continue;
      }

      if (is(TOK.OP, "++")) {
        next();
        const old = ref.get();
        if (ref.set) ref.set(old + 1);
        ref = { get: () => old };
        continue;
      }

      if (is(TOK.OP, "--")) {
        next();
        const old = ref.get();
        if (ref.set) ref.set(old - 1);
        ref = { get: () => old };
        continue;
      }

      break;
    }

    return ref;
  }

  function parsePrimary() {
    const t = peek();

    if (t.type === TOK.NUM) { next(); return { get: () => t.value }; }
    if (t.type === TOK.STR) { next(); return { get: () => t.value }; }

    if (t.type === TOK.TMPL) {
      next();
      let result = "";
      for (const { lit, exprSrc } of t.value) {
        result += lit;
        if (exprSrc) result += evaluate(exprSrc, scope);
      }
      return { get: () => result };
    }

    if (t.type === TOK.ID) {
      next();
      if (t.value === "true") return { get: () => true };
      if (t.value === "false") return { get: () => false };
      if (t.value === "null") return { get: () => null };
      if (t.value === "undefined") return { get: () => undefined };
      // Single-param arrow: x => expr
      if (is(TOK.OP, "=>")) {
        next(); // consume =>
        const param = t.value;
        const bodyStart = tokens[pos - 1].pos; // position after =>
        skipArrowBody();
        const bodyEnd = pos < tokens.length && tokens[pos - 1] ? tokens[pos - 1].pos : expr.length;
        const bodyExpr = expr.slice(bodyStart, bodyEnd).trim();
        return { get: () => (arg) => {
          const childScope = Object.create(scope);
          childScope[param] = arg;
          return evaluate(bodyExpr, childScope);
        }};
      }
      return makeScopeRef(scope, t.value, expr);
    }

    // Array literal: [expr, expr, ...spreadExpr]
    if (is(TOK.PUNC, "[")) {
      next();
      const elements = [];
      const parseElement = () => {
        if (is(TOK.PUNC, "...")) {
          next();
          const iter = parseAssignment().get();
          if (iter != null) for (const v of iter) elements.push(v);
        } else {
          elements.push(parseAssignment().get());
        }
      };
      if (!is(TOK.PUNC, "]")) {
        parseElement();
        while (is(TOK.PUNC, ",")) {
          next();
          if (is(TOK.PUNC, "]")) break; // trailing comma
          parseElement();
        }
      }
      expect(TOK.PUNC, "]");
      return { get: () => elements };
    }

    // Object literal: { key: expr, ...spreadExpr }
    if (is(TOK.PUNC, "{")) {
      next();
      const obj = {};
      if (!is(TOK.PUNC, "}")) {
        const parseEntry = () => {
          if (is(TOK.PUNC, "...")) {
            next();
            const source = parseAssignment().get();
            if (source != null) Object.assign(obj, source);
          } else {
            let key;
            const kt = peek();
            if (kt.type === TOK.ID) { key = next().value; }
            else if (kt.type === TOK.STR) { key = next().value; }
            else { key = String(next().value); }
            expect(TOK.PUNC, ":");
            obj[key] = parseAssignment().get();
          }
        };
        parseEntry();
        while (is(TOK.PUNC, ",")) {
          next();
          if (is(TOK.PUNC, "}")) break; // trailing comma
          parseEntry();
        }
      }
      expect(TOK.PUNC, "}");
      return { get: () => obj };
    }

    // Parenthesized expression or multi-param arrow: (x, y) => expr
    if (is(TOK.PUNC, "(")) {
      // Lookahead: detect (params) => arrow pattern
      let look = pos + 1;
      const paramList = [];
      let isArrow = false;
      if (look < tokens.length && tokens[look].value === ")") {
        // () => case
        if (look + 1 < tokens.length && tokens[look + 1].value === "=>") {
          isArrow = true;
          pos = look + 2; // skip past () =>
        }
      } else {
        // Try (id, id, ...) =>
        let p = look;
        while (p < tokens.length && tokens[p].type === TOK.ID) {
          paramList.push(tokens[p].value);
          p++;
          if (p < tokens.length && tokens[p].value === ",") p++;
          else break;
        }
        if (paramList.length > 0 && p < tokens.length && tokens[p].value === ")" &&
            p + 1 < tokens.length && tokens[p + 1].value === "=>") {
          isArrow = true;
          pos = p + 2; // skip past (params) =>
        }
      }
      if (isArrow) {
        const bodyStart = tokens[pos - 1].pos; // position after =>
        skipArrowBody();
        const bodyEnd = pos < tokens.length && tokens[pos - 1] ? tokens[pos - 1].pos : expr.length;
        const bodyExpr = expr.slice(bodyStart, bodyEnd).trim();
        const params = paramList;
        return { get: () => (...args) => {
          const childScope = Object.create(scope);
          params.forEach((p, i) => { childScope[p] = args[i]; });
          return evaluate(bodyExpr, childScope);
        }};
      }
      // Normal parenthesized expression
      next();
      const ref = parseAssignment();
      expect(TOK.PUNC, ")");
      return ref;
    }

    // End of input or unexpected token
    return { get: () => undefined };
  }

  const result = parseAssignment();
  return result.get();
}

/**
 * Create a reference to a scope variable (for get/set support).
 */
function makeScopeRef(scope, key, expr) {
  let found = false;
  for (const k in scope) { if (k === key) { found = true; break; } }
  if (!found && isDevMode()) {
    console.warn(`[Signet.js] Property "${key}" not found in scope (expression: "${expr}")`);
  }
  return {
    get: () => {
      const val = scope[key];
      return isSignal(val) ? val.value : val;
    },
    set: (v) => {
      const current = scope[key];
      if (isSignal(current)) { current.value = v; }
      else { scope[key] = v; }
    }
  };
}

/**
 * Create a reference to a member property of a parent object (for get/set).
 */
function makeMemberRef(parentRef, prop) {
  return {
    get: () => {
      const obj = parentRef.get();
      if (obj == null) {
        if (isDevMode()) console.warn(`[Signet.js] Cannot access "${prop}" on ${obj}`);
        return undefined;
      }
      return obj[prop];
    },
    parent: () => parentRef.get(),
    set: (v) => {
      const obj = parentRef.get();
      if (obj != null) obj[prop] = v;
    }
  };
}
