/**
 * js-if="expr" — Conditional rendering using comment anchors.
 *
 * Replaces the element with a comment placeholder. When the expression is
 * truthy, clones the template and walks the clone. When falsy, runs cleanups
 * and removes the clone.
 *
 */
import { effect } from "@preact/signals-core";
import { runCleanups } from "../cleanup.js";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope, walkFn, customDirs) => {
  const parent = el.parentNode;
  const anchor = el.ownerDocument.createComment("js-if");
  const template = el.cloneNode(true);
  template.removeAttribute("js-if");

  let current = el;
  let isInserted = true;

  parent.replaceChild(anchor, el);
  isInserted = false;
  current = anchor;

  const dispose = effect(() => {
    const val = evaluate(expr, scope);
    if (val && !isInserted) {
      const clone = template.cloneNode(true);
      walkFn(clone, scope, customDirs);
      parent.insertBefore(clone, anchor);
      current = clone;
      isInserted = true;
    } else if (!val && isInserted) {
      if (current !== anchor) {
        runCleanups(current);
        parent.removeChild(current);
      }
      current = anchor;
      isInserted = false;
    }
  });

  return () => {
    dispose();
    if (isInserted && current !== anchor) {
      runCleanups(current);
      if (current.parentNode) current.parentNode.removeChild(current);
    }
  };
};
