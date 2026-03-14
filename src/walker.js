/**
 * DOM walker — binds `js-` directives and scours attributes.
 * @module walker
 */

import { effect } from "@preact/signals-core";
import { addCleanup } from "./cleanup.js";

/**
 * @typedef {Object} ParsedDirective
 * @property {string}      name      — Directive name (e.g., "text", "on").
 * @property {string|null} arg       — Argument after colon (e.g., "click").
 * @property {string[]}    modifiers — Modifiers after dots (e.g., ["prevent"]).
 */

/**
 * Parse a directive attribute name into its parts.
 * Example: "js-on:click.prevent.stop" → { name: "on", arg: "click", modifiers: ["prevent","stop"] }
 *
 * @param {string} raw — Full attribute name e.g. "js-bind:title"
 * @returns {ParsedDirective}
 */
export function parseDirective(raw) {
  const rest = raw.slice(3);
  const [nameArg, ...modifiers] = rest.split(".");
  const colonIdx = nameArg.indexOf(":");
  if (colonIdx === -1) return { name: nameArg, arg: null, modifiers };
  return {
    name: nameArg.slice(0, colonIdx),
    arg: nameArg.slice(colonIdx + 1),
    modifiers
  };
}

/**
 * Create a DOM walker bound to a set of built-in directives.
 *
 * @param {Object.<string, function>} builtins — Built-in directive handlers.
 * @returns {function(Element, object, object): void} — The walk function.
 */
export function createWalker(builtins) {
  /**
   * Walk an element tree and bind all `js-` directives found on elements.
   * After binding, all `js-` attributes are stripped (scoured) for zero
   * framework footprint.
   *
   * @param {Element} el          — Root element to walk.
   * @param {object}  scope       — Reactive scope.
   * @param {object}  customDirs  — Custom directive registry.
   */
  function walk(el, scope, customDirs) {
    if (el.nodeType !== 1) return;

    const attrs = Array.from(el.attributes || []);
    const jsAttrs = attrs.filter(a => a.name.startsWith("js-"));

    // -- Structural directives first (js-if, js-for) --
    const ifAttr = jsAttrs.find(a => a.name === "js-if");
    if (ifAttr) {
      const dispose = builtins["if"](el, ifAttr.value, null, [], scope, walk, customDirs);
      if (dispose) addCleanup(el, dispose);
      return;
    }

    const forAttr = jsAttrs.find(a => a.name === "js-for");
    if (forAttr) {
      const dispose = builtins["for"](el, forAttr.value, null, [], scope, walk, customDirs);
      if (dispose) addCleanup(el, dispose);
      return;
    }

    const scopeAttr = jsAttrs.find(a => a.name === "js-scope");
    if (scopeAttr) {
      builtins["scope"](el, scopeAttr.value, null, [], scope, walk, customDirs);
      return;
    }

    // -- Regular directives --
    for (const attr of jsAttrs) {
      const { name, arg, modifiers } = parseDirective(attr.name);
      const expr = attr.value;

      const handler = (customDirs && customDirs[name]) || builtins[name];
      if (handler) {
        let cleanup;
        if (customDirs && customDirs[name]) {
          cleanup = handler({ el, exp: expr, arg, modifiers, scope, effect });
        } else {
          cleanup = handler(el, expr, arg, modifiers, scope);
        }
        if (typeof cleanup === "function") addCleanup(el, cleanup);
      }

      el.removeAttribute(attr.name);
    }

    // Walk children.
    const children = Array.from(el.childNodes);
    for (const child of children) {
      walk(child, scope, customDirs);
    }
  }

  return walk;
}
