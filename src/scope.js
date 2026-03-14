/**
 * Reactive scope creation utilities.
 * @module scope
 */

import { signal, computed } from "@preact/signals-core";

const BRAND = Symbol.for("preact-signals");

/**
 * Set value on a scope property. Used by js-model for two-way binding.
 *
 * @param {string} prop  — Property name (e.g., "name").
 * @param {object} scope
 * @param {*} value      — New value to assign.
 */
export function assignProp(prop, scope, value) {
  const target = scope[prop];
  if (target && typeof target === "object" && "value" in target) {
    target.value = value;
  }
}

/**
 * Wrap any getter properties on a data object with `computed` signals, and
 * wrap plain values with `signal`. This makes the entire state reactive.
 *
 * Getters and methods are bound to auto-unwrapping proxies:
 * - Inside getters: `this.count` reads the signal's current value.
 * - Inside methods: `this.count` reads, `this.count = x` writes through — no `.value` needed.
 *
 * @param {object} raw — Plain data object (may include getters and methods).
 * @returns {object}   — New object with signals/computeds.
 */
export function reactiveScope(raw) {
  const scope = {};
  const descriptors = Object.getOwnPropertyDescriptors(raw);

  // First pass: create signals for non-getter, non-function properties.
  for (const [key, desc] of Object.entries(descriptors)) {
    if (typeof desc.get === "function") continue;
    if (typeof desc.value === "function") continue; // handled in third pass
    if (desc.value != null && desc.value.brand === BRAND) {
      scope[key] = desc.value; // already a signal — use as-is, don't double-wrap
    } else {
      scope[key] = signal(desc.value);
    }
  }

  // Read-only auto-unwrap proxy — for getters (computed bodies).
  const unwrapped = new Proxy(scope, {
    get(target, prop, receiver) {
      const val = Reflect.get(target, prop, receiver);
      return val != null && val.brand === BRAND ? val.value : val;
    }
  });

  // Read+write proxy — for methods. `this.prop = x` writes through to the signal.
  const methodThis = new Proxy(scope, {
    get(target, prop, receiver) {
      const val = Reflect.get(target, prop, receiver);
      return val != null && val.brand === BRAND ? val.value : val;
    },
    set(target, prop, value) {
      const existing = target[prop];
      if (existing != null && existing.brand === BRAND) {
        existing.value = value;
      } else {
        target[prop] = value;
      }
      return true;
    }
  });

  // Second pass: wrap getters in computed, bound to the read-only proxy.
  for (const [key, desc] of Object.entries(descriptors)) {
    if (typeof desc.get === "function") {
      scope[key] = computed(desc.get.bind(unwrapped));
    }
  }

  // Third pass: bind methods to the read+write proxy.
  for (const [key, desc] of Object.entries(descriptors)) {
    if (typeof desc.value === "function") {
      scope[key] = desc.value.bind(methodThis);
    }
  }

  return scope;
}
