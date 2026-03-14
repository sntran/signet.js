/**
 * Signet.js — A tiny, signal-driven directive engine for HTML.
 *
 * Core engine: @preact/signals-core
 * Directive prefix: js- (e.g., js-text, js-on:click, js-if)
 *
 * This is the default (CSP-safe) entry point. Expression evaluation uses a
 * recursive descent parser — no eval() or new Function(). For a smaller
 * bundle that trades CSP compliance for size, use `signet.js/unsafe`.
 *
 * @module signet
 */

import { signal, computed, effect, batch } from "@preact/signals-core";
import { evaluate } from "./evaluate.js";
import { resolve, setDevMode } from "./resolve.js";
import { createEngine } from "./engine.js";

const { Signet, createApp } = createEngine(evaluate);

export default Signet;
export { createApp, signal, computed, effect, batch, setDevMode, resolve, evaluate };

// Auto-init: <script src="signet.js" defer init>
if (typeof document !== "undefined" && document.currentScript?.hasAttribute("init")) {
  document.querySelectorAll("[js-scope]").forEach(el => {
    if (el.parentElement?.closest("[js-scope]")) return; // skip nested
    const expr = el.getAttribute("js-scope") || "";
    const data = expr ? evaluate(expr, {}) : {};
    createApp(data).mount(el);
  });
}
