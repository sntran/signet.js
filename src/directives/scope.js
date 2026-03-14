/**
 * js-scope — Creates a child reactive scope from the expression.
 * Inherits parent scope via prototypal chain. Re-walks the element
 * with the new scope so all sibling directives and children use it.
 */

import { reactiveScope } from "../scope.js";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _modifiers, scope, walk, customDirs) => {
  const data = expr ? evaluate(expr, scope) : {};
  const childScope = Object.create(scope);
  Object.assign(childScope, reactiveScope(data));

  el.removeAttribute("js-scope");
  walk(el, childScope, customDirs);
};
