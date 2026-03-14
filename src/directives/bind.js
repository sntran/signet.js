/**
 * js-bind:[attr]="expr" — Reactively set an attribute or DOM property.
 *
 * Boolean DOM properties (checked, disabled, selected, etc.) are set directly
 * on the element property so they correctly sync when js-for reuses rows.
 * Other attributes use setAttribute / removeAttribute.
 */
import { effect } from "@preact/signals-core";

// Properties where setting the DOM property is required for correct behaviour.
// The HTML attribute only controls the default/initial state, not the live state.
const DOM_PROPS = new Set(["checked", "disabled", "selected", "multiple", "readonly", "indeterminate"]);

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, arg, _mods, scope) => {
  return effect(() => {
    const val = evaluate(expr, scope);
    if (DOM_PROPS.has(arg)) {
      el[arg] = !!val;
    } else if (val == null || val === false) {
      el.removeAttribute(arg);
    } else if (val === true) {
      el.setAttribute(arg, "");
    } else {
      el.setAttribute(arg, String(val));
    }
  });
};
