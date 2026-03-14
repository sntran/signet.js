/**
 * js-html="expr" — Reactively set el.innerHTML.
 * WARNING: Only use with trusted data; this sets raw HTML.
 */
import { effect } from "@preact/signals-core";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope) => {
  return effect(() => { el.innerHTML = evaluate(expr, scope); });
};
