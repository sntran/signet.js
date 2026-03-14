/**
 * Signet.js — Core engine factory.
 *
 * Creates the Signet constructor and createApp builder, parameterized by
 * the expression evaluator. This enables tree-shaking: when the user imports
 * from the unsafe entry point, the CSP-safe parser is excluded from the bundle.
 *
 * @module engine
 */

import { signal, computed, batch } from "@preact/signals-core";
import { runCleanups } from "./cleanup.js";
import { reactiveScope } from "./scope.js";
import { createBuiltins } from "./directives/index.js";
import { createWalker } from "./walker.js";

/**
 * @typedef {Object} SignetApp
 * @property {(obj: Object) => void} store       — Register global state.
 * @property {(name: string, fn: DirectiveHandler) => void} directive — Register a custom directive.
 * @property {() => void} unmount                — Tear down all effects and cleanups.
 * @property {Object} scope                      — The reactive scope (for debugging).
 */

/**
 * @typedef {Object} DirectiveContext
 * @property {Element}    el        — The DOM element.
 * @property {string}     exp       — The expression string.
 * @property {string|null} arg      — Directive argument (e.g., "click" in js-on:click).
 * @property {string[]}   modifiers — List of modifiers.
 * @property {Object}     scope     — The reactive scope.
 * @property {function}   effect    — Effect helper from @preact/signals-core.
 */

/**
 * @callback DirectiveHandler
 * @param {DirectiveContext} ctx — The directive context.
 * @returns {Function|void}     — Optional cleanup function.
 */

/**
 * @typedef {Object} AppBuilder
 * @property {(obj: Object) => AppBuilder} store       — Register store data (chainable).
 * @property {(name: string, fn: DirectiveHandler) => AppBuilder} directive — Register directive (chainable).
 * @property {(elOrSelector: Element|string) => SignetApp} mount — Mount onto a root element.
 */

/**
 * Create a Signet engine bound to a specific expression evaluator.
 *
 * @param {function(string, object): *} evaluate — Expression evaluator function.
 * @returns {{ Signet: function, createApp: function }}
 */
export function createEngine(evaluate) {
  const builtins = createBuiltins(evaluate);
  const walk = createWalker(builtins);

  /** Global store data merged into every Signet() scope. */
  let _globalStore = {};

  /**
   * Shared mount logic used by both Signet() and createApp().mount().
   *
   * @param {Element}  rootEl       — Root DOM element to bind.
   * @param {Function|Object} dataOrFn — Data function or plain object.
   * @param {Object}   customDirs   — Custom directive registry.
   * @param {Object}   initialStore — Initial store data.
   * @param {boolean}  isGlobal     — Whether to use the global store.
   * @returns {SignetApp}
   */
  function _mount(rootEl, dataOrFn, customDirs, initialStore, isGlobal) {
    const storeScope = reactiveScope(initialStore);
    const localData = typeof dataOrFn === "function" ? dataOrFn() : (dataOrFn || {});
    const localScope = reactiveScope(localData);

    const scope = Object.create(storeScope);
    Object.assign(scope, localScope);
    scope.$signal = signal;
    scope.$computed = computed;
    scope.$batch = batch;

    walk(rootEl, scope, customDirs);

    return {
      store(obj) {
        if (isGlobal) Object.assign(_globalStore, obj);
        const newStore = reactiveScope(obj);
        Object.assign(storeScope, newStore);
        for (const k of Object.keys(newStore)) {
          if (!(k in localScope)) scope[k] = newStore[k];
        }
      },
      directive(name, fn) { customDirs[name] = fn; },
      unmount() { runCleanups(rootEl); },
      scope
    };
  }

  /**
   * Mount Signet.js onto a root element.
   *
   * @param {Element}   rootEl   — The root DOM element to bind.
   * @param {Function}  [dataFn] — Function returning initial data object.
   * @returns {SignetApp}
   */
  function Signet(rootEl, dataFn) {
    return _mount(rootEl, dataFn, {}, _globalStore, true);
  }

  /**
   * Create an app builder (petite-vue style API).
   *
   * Usage:
   *   createApp({ count: 0 })
   *     .store({ theme: 'dark' })
   *     .directive('log', ctx => console.log(ctx.exp))
   *     .mount('#app')
   *
   * @param {Function|Object} dataOrFn — Data function or plain object.
   * @returns {AppBuilder}
   */
  function createApp(dataOrFn) {
    const customDirs = {};
    const storeData = {};

    /** @type {AppBuilder} */
    const app = {
      store(obj) { Object.assign(storeData, obj); return app; },
      directive(name, fn) { customDirs[name] = fn; return app; },
      mount(elOrSelector) {
        const el = typeof elOrSelector === "string"
          ? document.querySelector(elOrSelector) : elOrSelector;
        return _mount(el, dataOrFn, customDirs, storeData, false);
      }
    };

    return app;
  }

  return { Signet, createApp };
}
