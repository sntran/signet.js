/**
 * Signet.js — Unsafe-eval entry point.
 *
 * Uses new Function() for expression evaluation. NOT CSP-safe, but produces
 * a smaller bundle when tree-shaking removes the recursive descent parser.
 *
 * Usage:
 *   import Signet, { createApp } from "signet.js/unsafe";
 *
 * @module signet-unsafe
 */

import { signal, computed, effect, batch } from "@preact/signals-core";
import { evaluate } from "./evaluate-unsafe.js";
import { resolve, setDevMode } from "./resolve.js";
import { createEngine } from "./engine.js";

const { Signet, createApp } = createEngine(evaluate);

export default Signet;
export { createApp, signal, computed, effect, batch, setDevMode, resolve, evaluate };

// Auto-init: <script src="signet.js/unsafe" defer init>
if (typeof document !== "undefined" && document.currentScript?.hasAttribute("init")) {
  document.querySelectorAll("[js-scope]").forEach(el => {
    if (el.parentElement?.closest("[js-scope]")) return; // skip nested
    const expr = el.getAttribute("js-scope") || "";
    const data = expr ? evaluate(expr, {}) : {};
    createApp(data).mount(el);
  });
}
