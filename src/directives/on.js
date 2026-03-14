/**
 * js-on:[event].modifiers="expr" — Attach an event listener.
 * Modifiers: .prevent, .stop, .self, .once
 */

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, arg, modifiers, scope) => {
  const opts = {};
  if (modifiers.includes("once")) opts.once = true;

  const handler = (e) => {
    if (modifiers.includes("self") && e.target !== el) return;
    if (modifiers.includes("prevent")) e.preventDefault();
    if (modifiers.includes("stop")) e.stopPropagation();
    const evScope = Object.create(scope);
    evScope.$event = e;
    evaluate(expr, evScope);
  };

  el.addEventListener(arg, handler, opts);
  return () => el.removeEventListener(arg, handler, opts);
};
