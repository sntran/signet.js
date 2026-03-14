/**
 * js-for="item in list" — List rendering using comment anchors.
 *
 * Renders a clone of the template element for each item in the list.
 * Uses two comment anchors (start/end) to track the region.
 *
 * Optimization: reuses existing DOM nodes by updating their item/index
 * signals in place. Only creates or removes nodes when the list length changes.
 *
 */
import { effect, signal } from "@preact/signals-core";
import { runCleanups } from "../cleanup.js";

/** @type {import('./index.js').DirectiveFactory} */
export default (evaluate) => (el, expr, _arg, _mods, scope, walkFn, customDirs) => {
  const match = expr.match(/^\s*(\w+)\s+in\s+(.+)$/);
  if (!match) throw new Error(`js-for: invalid expression "${expr}"`);
  const [, itemName, listExpr] = match;

  const parent = el.parentNode;
  const startAnchor = el.ownerDocument.createComment("js-for-start");
  const endAnchor = el.ownerDocument.createComment("js-for-end");
  const template = el.cloneNode(true);
  template.removeAttribute("js-for");

  parent.insertBefore(startAnchor, el);
  parent.insertBefore(endAnchor, el);
  parent.removeChild(el);

  let rows = [];

  const dispose = effect(() => {
    const list = evaluate(listExpr, scope);
    const items = Array.isArray(list) ? list : [];
    const oldLen = rows.length;
    const newLen = items.length;

    // Update existing rows in place.
    const minLen = Math.min(oldLen, newLen);
    for (let i = 0; i < minLen; i++) {
      const row = rows[i];
      row.itemSignal.value = items[i];
      row.indexSignal.value = i;
    }

    // Append new rows if list grew.
    for (let i = oldLen; i < newLen; i++) {
      const childScope = Object.create(scope);
      const itemSignal = signal(items[i]);
      const indexSignal = signal(i);
      childScope[itemName] = itemSignal;
      childScope.$index = indexSignal;

      const clone = template.cloneNode(true);
      walkFn(clone, childScope, customDirs);
      parent.insertBefore(clone, endAnchor);
      rows.push({ node: clone, itemSignal, indexSignal });
    }

    // Remove excess rows if list shrank.
    for (let i = newLen; i < oldLen; i++) {
      const row = rows[i];
      runCleanups(row.node);
      if (row.node.parentNode) row.node.parentNode.removeChild(row.node);
    }
    if (newLen < oldLen) rows.length = newLen;
  });

  return () => {
    dispose();
    for (const row of rows) {
      runCleanups(row.node);
      if (row.node.parentNode) row.node.parentNode.removeChild(row.node);
    }
    rows = [];
  };
};
