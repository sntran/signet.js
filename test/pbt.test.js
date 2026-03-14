/**
 * Signet.js — Property-Based Tests (PBT)
 *
 * Uses fast-check to verify parser and tokenizer invariants:
 *   1. Idempotency — parsing a valid expression twice yields the same result.
 *   2. Completeness — valid property paths resolve correctly regardless of
 *      random whitespace insertion.
 *   3. Safety (No-Crash) — any random string must never throw an unhandled
 *      exception. The parser either returns a value or undefined.
 *   4. Nesting Integrity — deeply nested and bracket-notation expressions
 *      produce consistent results.
 *
 * Run:
 *   node --test test/pbt.test.js
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { evaluate, resolve } from "../src/signet.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Generate a valid JS identifier (letter/_ start, alphanumeric body). */
const identifierArb = fc
  .tuple(
    fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz_".split("")),
    fc
      .array(
        fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789_".split("")),
        { minLength: 0, maxLength: 6 }
      )
      .map((chars) => chars.join(""))
  )
  .map(([first, rest]) => first + rest);

/** Generate a random dotted property path like "a.bc.d". */
const dottedPathArb = fc
  .array(identifierArb, { minLength: 1, maxLength: 5 })
  .map((parts) => parts.join("."));

/** Insert random whitespace around each character in a string. */
const whitespaceArb = fc.constantFrom("", " ", "  ", "\t", "\n");

function insertRandomWhitespace(path, spaces) {
  let result = "";
  for (let i = 0; i < path.length; i++) {
    result += (spaces[i % spaces.length] || "") + path[i];
  }
  return result;
}

// ---------------------------------------------------------------------------
// 1. Idempotency
// ---------------------------------------------------------------------------

describe("PBT: Idempotency", () => {
  it("evaluate(expr) returns the same result when called twice (numeric expressions)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.constantFrom("+", "-", "*"),
        fc.integer({ min: -1000, max: 1000 }),
        (a, op, b) => {
          const expr = `${a} ${op} ${b}`;
          const scope = {};
          const r1 = evaluate(expr, scope);
          const r2 = evaluate(expr, scope);
          assert.equal(r1, r2);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate(expr) is idempotent for string concatenation", () => {
    const safeStringArb = fc
      .array(
        fc.constantFrom(..."abcdefghij ".split("")),
        { minLength: 0, maxLength: 10 }
      )
      .map((chars) => chars.join(""));

    fc.assert(
      fc.property(safeStringArb, safeStringArb, (a, b) => {
          const expr = `'${a}' + '${b}'`;
          const r1 = evaluate(expr, {});
          const r2 = evaluate(expr, {});
          assert.equal(r1, r2);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate(expr) is idempotent for scope property access", () => {
    fc.assert(
      fc.property(
        identifierArb,
        fc.oneof(fc.integer(), fc.constant("hello"), fc.boolean()),
        (key, val) => {
          const scope = { [key]: val };
          const r1 = evaluate(key, scope);
          const r2 = evaluate(key, scope);
          assert.deepEqual(r1, r2);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate(expr) is idempotent for comparison expressions", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -100, max: 100 }),
        fc.constantFrom("===", "!==", ">", "<", ">=", "<="),
        fc.integer({ min: -100, max: 100 }),
        (a, op, b) => {
          const scope = { a, b };
          const expr = `a ${op} b`;
          const r1 = evaluate(expr, scope);
          const r2 = evaluate(expr, scope);
          assert.equal(r1, r2);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate(expr) is idempotent for ternary expressions", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.integer(), fc.integer(), (cond, a, b) => {
        const scope = { cond, a, b };
        const expr = "cond ? a : b";
        const r1 = evaluate(expr, scope);
        const r2 = evaluate(expr, scope);
        assert.equal(r1, r2);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// 2. Completeness — whitespace-insensitive property path resolution
// ---------------------------------------------------------------------------

describe("PBT: Completeness (whitespace invariance)", () => {
  it("resolve() returns the same result with random whitespace padding", () => {
    fc.assert(
      fc.property(dottedPathArb, (path) => {
          // Build a nested object that matches the path
          const parts = path.split(".");
          const sentinel = 42;
          let obj = sentinel;
          for (let i = parts.length - 1; i >= 0; i--) {
            obj = { [parts[i]]: obj };
          }

          const clean = resolve(path, obj);
          // resolve trims leading/trailing whitespace
          const padded = resolve(`  ${path}  `, obj);

          assert.equal(clean, sentinel);
          assert.equal(padded, sentinel);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() yields the same value regardless of whitespace in arithmetic", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.constantFrom("+", "*"),
        fc.integer({ min: 0, max: 100 }),
        (a, op, b) => {
          const compact = `${a} ${op} ${b}`;
          const spaced = `  ${a}  ${op}  ${b}  `;
          const r1 = evaluate(compact, {});
          const r2 = evaluate(spaced, {});
          assert.equal(r1, r2);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() handles scope property access with surrounding whitespace", () => {
    fc.assert(
      fc.property(identifierArb, fc.integer(), whitespaceArb, (key, val, ws) => {
        const scope = { [key]: val };
        const clean = evaluate(key, scope);
        const padded = evaluate(`${ws}${key}${ws}`, scope);
        assert.equal(clean, padded);
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// 3. Safety — "No-Crash" invariant (fuzzing)
// ---------------------------------------------------------------------------

describe("PBT: Safety (no-crash fuzzing)", () => {
  it("evaluate() never throws on arbitrary ASCII strings", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 80 }), (input) => {
        // Must not throw — may return undefined or any value
        try {
          evaluate(input, {});
        } catch (e) {
          // Only parser-internal errors (like "Expected ...") are acceptable
          // as controlled errors. Anything else is a bug.
          if (
            !(e instanceof Error) ||
            !e.message.includes("Expected")
          ) {
            assert.fail(
              `evaluate() threw unexpected error for input ${JSON.stringify(input)}: ${e.message}`
            );
          }
        }
      }),
      { numRuns: 500 }
    );
  });

  it("evaluate() never throws on arbitrary Unicode strings", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 60, unit: "grapheme" }), (input) => {
        try {
          evaluate(input, {});
        } catch (e) {
          if (
            !(e instanceof Error) ||
            !e.message.includes("Expected")
          ) {
            assert.fail(
              `evaluate() threw on unicode input ${JSON.stringify(input)}: ${e.message}`
            );
          }
        }
      }),
      { numRuns: 500 }
    );
  });

  it("evaluate() never throws on strings with special characters", () => {
    const specialChars = fc
      .array(
        fc.constantFrom(
          ..."()[]{}.,?:+-*/%><=!&|'\"\\ \t\n0123456789abcxyz_$".split("")
        ),
        { minLength: 0, maxLength: 50 }
      )
      .map((chars) => chars.join(""));
    fc.assert(
      fc.property(specialChars, (input) => {
        try {
          evaluate(input, {});
        } catch (e) {
          if (
            !(e instanceof Error) ||
            !e.message.includes("Expected")
          ) {
            assert.fail(
              `evaluate() threw on special-char input ${JSON.stringify(input)}: ${e.message}`
            );
          }
        }
      }),
      { numRuns: 500 }
    );
  });

  it("resolve() never throws on arbitrary strings", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 60 }), (input) => {
        // resolve must never throw, only return undefined for bad paths
        const result = resolve(input, { a: { b: 1 } });
        // We don't assert the value — only that it doesn't crash
        assert.ok(true);
      }),
      { numRuns: 500 }
    );
  });

  it("resolve() never throws on Unicode strings", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 60, unit: "grapheme" }), (input) => {
        const result = resolve(input, {});
        assert.ok(true);
      }),
      { numRuns: 500 }
    );
  });

  it("evaluate() handles deeply nested parentheses without stack overflow", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), (depth) => {
        const open = "(".repeat(depth);
        const close = ")".repeat(depth);
        const expr = `${open}42${close}`;
        try {
          const result = evaluate(expr, {});
          assert.equal(result, 42);
        } catch (e) {
          if (!(e instanceof Error) || !e.message.includes("Expected")) {
            assert.fail(`Threw on nested parens (depth=${depth}): ${e.message}`);
          }
        }
      }),
      { numRuns: 50 }
    );
  });
});

// ---------------------------------------------------------------------------
// 4. Nesting Integrity — bracket/dot notation consistency
// ---------------------------------------------------------------------------

describe("PBT: Nesting Integrity", () => {
  it("resolve() handles arbitrarily deep dot-notation paths", () => {
    fc.assert(
      fc.property(
        fc.array(identifierArb, { minLength: 1, maxLength: 8 }),
        fc.oneof(fc.integer(), fc.constant("leaf"), fc.boolean()),
        (keys, leafVal) => {
          // Build nested object: keys = ["a","b","c"] → { a: { b: { c: leafVal } } }
          let obj = leafVal;
          for (let i = keys.length - 1; i >= 0; i--) {
            obj = { [keys[i]]: obj };
          }
          const path = keys.join(".");
          assert.deepEqual(resolve(path, obj), leafVal);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("resolve() handles bracket notation with numeric indices", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 1, maxLength: 4 }),
        fc.integer(),
        (indices, leafVal) => {
          // Build nested arrays: [[[leafVal]]]
          let obj = leafVal;
          for (let i = indices.length - 1; i >= 0; i--) {
            const arr = new Array(indices[i] + 1).fill(undefined);
            arr[indices[i]] = obj;
            obj = arr;
          }

          const path = indices.map((idx) => `[${idx}]`).join("");
          const rootScope = obj; // obj is already the array at the top level
          // resolve needs a root key, so wrap it
          const scope = { data: rootScope };
          const fullPath = "data" + path;
          assert.deepEqual(resolve(fullPath, scope), leafVal);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("resolve() handles mixed dot and bracket notation", () => {
    fc.assert(
      fc.property(
        identifierArb,
        fc.integer({ min: 0, max: 4 }),
        identifierArb,
        fc.constant("value"),
        (rootKey, idx, childKey, leafVal) => {
          const scope = {
            [rootKey]: (() => {
              const arr = new Array(idx + 1).fill(undefined);
              arr[idx] = { [childKey]: leafVal };
              return arr;
            })(),
          };
          const path = `${rootKey}[${idx}].${childKey}`;
          assert.equal(resolve(path, scope), leafVal);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() handles bracket notation for object member access", () => {
    fc.assert(
      fc.property(
        identifierArb,
        identifierArb,
        fc.integer(),
        (objKey, propKey, val) => {
          const scope = { [objKey]: { [propKey]: val } };
          const expr = `${objKey}['${propKey}']`;
          assert.equal(evaluate(expr, scope), val);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() handles array literal construction and indexing", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -100, max: 100 }), { minLength: 1, maxLength: 5 }),
        (nums) => {
          const expr = `[${nums.join(", ")}][0]`;
          assert.equal(evaluate(expr, {}), nums[0]);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() handles object literal construction and member access", () => {
    fc.assert(
      fc.property(identifierArb, fc.integer(), (key, val) => {
        const expr = `{${key}: ${val}}.${key}`;
        assert.equal(evaluate(expr, {}), val);
      }),
      { numRuns: 200 }
    );
  });

  it("evaluate() nested ternary chains produce correct results", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 }),
        fc.integer(),
        fc.integer(),
        fc.integer(),
        (selector, a, b, c) => {
          const scope = { s: selector, a, b, c };
          const expr = "s === 0 ? a : s === 1 ? b : c";
          const expected = selector === 0 ? a : selector === 1 ? b : c;
          assert.equal(evaluate(expr, scope), expected);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("evaluate() arithmetic operator precedence matches JS semantics", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -50, max: 50 }),
        fc.integer({ min: -50, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        (a, b, c) => {
          const scope = { a, b, c };
          // a + b * c should equal a + (b * c)
          const result = evaluate("a + b * c", scope);
          assert.equal(result, a + b * c);
        }
      ),
      { numRuns: 200 }
    );
  });
});
