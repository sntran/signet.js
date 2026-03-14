/**
 * js-ref="name" — Assign the element to a signal in scope.
 * On unmount, signal.value is set to null.
 */

/** @type {import('./index.js').DirectiveFactory} */
export default (_evaluate) => (el, expr, _arg, _mods, scope) => {
  const refSignal = scope[expr.trim()];
  if (refSignal && "value" in refSignal) {
    refSignal.value = el;
    return () => { refSignal.value = null; };
  }
};
