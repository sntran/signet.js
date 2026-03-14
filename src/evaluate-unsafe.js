/**
 * Unsafe expression evaluator — uses new Function() for smaller bundles.
 * NOT CSP-safe. Use only when Content-Security-Policy allows unsafe-eval.
 *
 * Provides the same API as the CSP-safe evaluate module so the two are
 * interchangeable via tree-shaking.
 *
 * @module evaluate-unsafe
 */

/** Brand symbol used by @preact/signals-core to tag signal instances. */
const BRAND = Symbol.for("preact-signals");

/** @param {*} v @returns {boolean} */
function isSignal(v) { return v != null && v.brand === BRAND; }

/**
 * Create a Proxy that auto-unwraps signals on property access and
 * writes to signal.value on property assignment.
 */
function autoUnwrap(scope) {
  return new Proxy(scope, {
    get(target, key, _receiver) {
      const val = target[key];
      return isSignal(val) ? val.value : val;
    },
    set(target, key, value) {
      // Walk prototype chain to find the signal holder.
      const current = target[key];
      if (isSignal(current)) { current.value = value; }
      else { target[key] = value; }
      return true;
    }
  });
}

/**
 * Evaluate an expression string against a scope object using new Function().
 *
 * Wraps the scope in a Proxy that auto-unwraps signals, so users can write
 * `count` instead of `count.value` in expressions.
 *
 * @param {string} expr    — Expression to evaluate.
 * @param {object} scope   — Scope object whose keys are available.
 * @returns {*}            — Result of the expression.
 */
export function evaluate(expr, scope) {
  const wrapped = autoUnwrap(scope);
  try {
    // Try as expression first (most common case).
    return new Function("$s", `with($s){return(${expr})}`)(wrapped);
  } catch {
    try {
      // Fall back to statement form (e.g., assignments without return value).
      return new Function("$s", `with($s){${expr}}`)(wrapped);
    } catch {
      return undefined;
    }
  }
}
