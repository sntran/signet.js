/**
 * Built-in directives registry.
 *
 * Factory function that creates all directive handlers with the provided
 * evaluator, enabling tree-shaking of the CSP-safe parser when the
 * unsafe-eval evaluator is used instead.
 *
 * @module directives
 */

/**
 * A built-in directive handler bound to a specific element.
 *
 * @callback BuiltinDirective
 * @param {Element}    el        — The DOM element.
 * @param {string}     expr      — The expression string.
 * @param {string|null} arg      — Directive argument (e.g., "click" in js-on:click).
 * @param {string[]}   modifiers — Dot-separated modifiers.
 * @param {Object}     scope     — The reactive scope.
 * @param {Function}   [walkFn]  — Walk function (structural directives only).
 * @param {Object}     [customDirs] — Custom directive registry (structural directives only).
 * @returns {Function|void}      — Optional cleanup function.
 */

/**
 * A factory that receives an evaluator and returns a {@link BuiltinDirective}.
 *
 * @callback DirectiveFactory
 * @param {function(string, Object): *} evaluate — Expression evaluator.
 * @returns {BuiltinDirective}
 */

import text from "./text.js";
import html from "./html.js";
import show from "./show.js";
import bind from "./bind.js";
import on from "./on.js";
import model from "./model.js";
import once from "./once.js";
import cloak from "./cloak.js";
import ref from "./ref.js";
import ifDirective from "./if.js";
import forDirective from "./for.js";
import scopeDirective from "./scope.js";

/**
 * Create the built-in directives registry, injecting the evaluator function.
 *
 * @param {function(string, object): *} evaluate — Expression evaluator.
 * @returns {Object.<string, function>} — Map of directive name → handler.
 */
export function createBuiltins(evaluate) {
  return {
    text: text(evaluate),
    html: html(evaluate),
    show: show(evaluate),
    bind: bind(evaluate),
    on: on(evaluate),
    model: model(evaluate),
    once: once(evaluate),
    cloak: cloak(evaluate),
    ref: ref(evaluate),
    "if": ifDirective(evaluate),
    "for": forDirective(evaluate),
    scope: scopeDirective(evaluate),
  };
}
