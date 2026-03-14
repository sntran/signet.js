/**
 * Developer mode and path resolution utilities.
 * @module resolve
 */

/** Developer mode flag — set to true to enable warning logs. */
let _devMode = false;

/**
 * Enable or disable developer mode debug logging.
 * When enabled, failed property resolutions log a warning to the console.
 *
 * @param {boolean} enabled
 */
export function setDevMode(enabled) {
  _devMode = !!enabled;
}

/**
 * Check if developer mode is enabled.
 * @returns {boolean}
 */
export function isDevMode() {
  return _devMode;
}

/**
 * Safely resolve a dotted/bracket property path on a scope object.
 * Supports dot notation (user.profile.name) and bracket notation (list[0],
 * obj["key"]). Returns undefined if any segment is missing.
 *
 * @param {string} path   — Path (e.g., "user.profile.name", "list[0]").
 * @param {object} scope  — Scope to resolve against.
 * @returns {*}           — Resolved value or undefined.
 */
export function resolve(path, scope) {
  const parts = [];
  let i = 0, seg = "";
  const s = path.trim();
  while (i < s.length) {
    const ch = s[i];
    if (ch === ".") {
      if (seg) parts.push(seg);
      seg = ""; i++;
    } else if (ch === "[") {
      if (seg) parts.push(seg);
      seg = ""; i++;
      let inner = "";
      while (i < s.length && s[i] !== "]") { inner += s[i++]; }
      i++; // skip ']'
      const trimmed = inner.trim();
      if ((trimmed[0] === '"' && trimmed[trimmed.length - 1] === '"') ||
          (trimmed[0] === "'" && trimmed[trimmed.length - 1] === "'")) {
        parts.push(trimmed.slice(1, -1));
      } else {
        parts.push(trimmed);
      }
    } else {
      seg += ch; i++;
    }
  }
  if (seg) parts.push(seg);

  if (parts.length === 0) return undefined;
  let obj = scope;
  for (const part of parts) {
    if (obj == null) {
      if (_devMode) console.warn(`[Signet.js] resolve: "${path}" failed at "${part}"`);
      return undefined;
    }
    obj = obj[part];
  }
  return obj;
}
