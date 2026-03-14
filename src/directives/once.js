/**
 * js-once="expr" — Evaluate expression once, no reactive tracking.
 */

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope) => {
  el.textContent = evaluate(expr, scope);
};
