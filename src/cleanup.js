/**
 * Element cleanup tracking.
 * @module cleanup
 */

/** @type {WeakMap<Element, Function[]>} Cleanup tasks keyed by element. */
const _cleanups = new WeakMap();

/**
 * Register a cleanup function for an element. Called when the element is
 * removed from the DOM (e.g., js-if toggling off, js-for list shrinking).
 *
 * @param {Element} el
 * @param {Function} fn
 */
export function addCleanup(el, fn) {
  let list = _cleanups.get(el);
  if (!list) { list = []; _cleanups.set(el, list); }
  list.push(fn);
}

/**
 * Recursively run all cleanup functions for `el` and its descendants.
 * Children are cleaned first (depth-first) to ensure inner effects
 * dispose before outer ones.
 *
 * @param {Element} el
 */
export function runCleanups(el) {
  if (el.childNodes) {
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 1) runCleanups(child);
    }
  }
  const fns = _cleanups.get(el);
  if (fns) { fns.forEach(fn => fn()); _cleanups.delete(el); }
}
