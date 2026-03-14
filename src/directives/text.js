/**
 * js-text="expr" — Reactively set el.textContent.
 */
import { effect } from "@preact/signals-core";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope) => {
  return effect(() => { el.textContent = evaluate(expr, scope); });
};
