/**
 * js-show="expr" — Toggle display:none based on truthiness.
 */
import { effect } from "@preact/signals-core";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope) => {
  return effect(() => { el.style.display = evaluate(expr, scope) ? "" : "none"; });
};
