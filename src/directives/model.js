/**
 * js-model="prop" — Two-way data binding for form elements.
 * Sets input value from signal and updates signal on input/change.
 */
import { effect } from "@preact/signals-core";
import { assignProp } from "../scope.js";

/** @type {import('./index.js').DirectiveFactory} */
export default (_evaluate) => (el, expr, _arg, _mods, scope) => {
  const prop = expr.trim();
  const isCheckbox = el.type === "checkbox";
  const isRadio = el.type === "radio";
  const isSelect = el.tagName === "SELECT";
  const eventName = (isCheckbox || isRadio || isSelect) ? "change" : "input";

  // Scope → DOM
  const dispose = effect(() => {
    const sig = scope[prop];
    const val = (sig && typeof sig === "object" && "value" in sig) ? sig.value : sig;
    if (isCheckbox) {
      el.checked = !!val;
    } else if (isRadio) {
      el.checked = (el.value === String(val));
    } else {
      el.value = val == null ? "" : String(val);
    }
  });

  // DOM → Scope
  const handler = () => {
    let val;
    if (isCheckbox) {
      val = el.checked;
    } else if (isRadio) {
      val = el.value;
    } else {
      val = el.value;
    }
    assignProp(prop, scope, val);
  };

  el.addEventListener(eventName, handler);
  return () => { dispose(); el.removeEventListener(eventName, handler); };
};
