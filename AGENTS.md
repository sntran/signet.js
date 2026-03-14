# AGENTS.md — Signet.js AI Agent Guide

> Instructions and context for the next AI agent working on this project.

## Project Overview

**Signet.js** is a signal-driven directive engine for HTML (~15KB bundled, ~5KB gzip).
It uses `@preact/signals-core` for fine-grained reactivity and a `js-` prefixed
directive system that is scoured (stripped) from the DOM after binding.

## Architecture

### Files

| File | Purpose |
|------|---------|
| `src/signet.js` | Main entry point (CSP-safe) — re-exports public API |
| `src/signet-unsafe.js` | Alternate entry point (unsafe-eval) — smaller bundle |
| `src/engine.js` | Core engine factory — `createEngine(evaluate)`, `createApp` |
| `src/evaluate.js` | CSP-safe tokenizer + recursive descent parser |
| `src/evaluate-unsafe.js` | `new Function()` based evaluator (tree-shakeable) |
| `src/resolve.js` | `resolve()` path resolver, `setDevMode()` |
| `src/cleanup.js` | `addCleanup()`, `runCleanups()` — element lifecycle |
| `src/scope.js` | `reactiveScope()`, `assignProp()` — scope creation |
| `src/walker.js` | `createWalker()`, `parseDirective()` — DOM traversal |
| `src/directives/*.js` | Individual directive handlers (factory pattern) |
| `src/directives/index.js` | `createBuiltins(evaluate)` — aggregates directives |
| `test/signet.test.js` | Full test suite (210 tests, node:test + linkedom) |
| `test/pbt.test.js` | Property-based tests (22 tests, fast-check + node:test) |
| `bench/benchmark.js` | Performance benchmark script |
| `package.json` | Project config (type: module, ESM, exports map) |

### Core Concepts

1. **Signals**: All state values are wrapped in `signal()` from
   `@preact/signals-core`. Getters are wrapped in `computed()`.

2. **Scope**: Built via `Object.create()` for prototypal inheritance. Global
   store sits on the prototype chain so local scope overrides global.

3. **Walk**: The `walk(el, scope, customDirs)` function recursively processes
   all elements with `js-` attributes. Structural directives (`js-if`, `js-for`)
   are handled first and manage their own sub-trees.

4. **Scouring**: After binding, ALL `js-` attributes are removed from the DOM.
   This is the "zero footprint" guarantee.

5. **Cleanup**: A `WeakMap<Element, Function[]>` tracks cleanup functions.
   `runCleanups(el)` recursively runs cleanups depth-first when elements are
   removed.

### Directive Registry

Built-in directives are stored in the `builtins` object:

- `text` — `el.textContent = evaluate(expr, scope)`
- `html` — `el.innerHTML = evaluate(expr, scope)`
- `show` — `el.style.display = truthy ? "" : "none"`
- `bind` — Set/remove attribute based on value
- `on` — Event listener with modifier support
- `model` — Two-way binding (model handler still reads signal `.value` directly)
- `once` — One-time evaluation (no effect wrapper)
- `cloak` — No-op (attribute is stripped by scouring)
- `ref` — Assign element to signal; null on cleanup
- `scope` — Inline reactive scope from expression (`js-scope="{ count: 0 }"`)
- `if` — Conditional rendering via comment anchor
- `for` — List rendering via start/end comment anchors

### Expression Evaluation

Expressions are evaluated using a **Secure Expression Resolver** — a custom
recursive descent parser + evaluator. **No `eval()` or `new Function()`** is
used, ensuring full CSP (Content Security Policy) compliance.

The parser supports:
- Property access: `obj.prop`, `items[0]`
- Literals: numbers, strings, booleans, null, undefined
- Arithmetic: `+`, `-`, `*`, `/`, `%`
- Comparison: `>`, `<`, `>=`, `<=`, `===`, `!==`, `==`, `!=`
- Logical: `&&`, `||`, `!`
- Ternary: `cond ? a : b`
- Assignment: `lhs = rhs`
- Postfix: `count++`, `count--`
- Function calls: `fn()`, `fn(arg1, arg2)`
- Spread in arrays: `[...arr, item]`, `[...a, ...b]`
- Spread in objects: `{ ...obj, key: val }`
- Spread in function calls: `fn(...args)`
- Template literals: `` `Hello ${name}!` ``
- Arrow functions: `x => x * 2`, `(a, b) => a + b`
- `typeof`: `typeof val === 'string'`
- Parenthesized: `(a + b) * c`

**Auto-Unwrap**: Scope variables that are signals are automatically unwrapped
when accessed in expressions. Write `count` instead of `count.value`. The
evaluator detects signals via the `@preact/signals-core` brand symbol and reads
`.value` transparently, registering reactive dependencies in the current effect
context. Assignment (`count = 5`) and postfix (`count++`) write through to
`signal.value` automatically.

**Developer Mode**: Call `setDevMode(true)` to enable console warnings when
property resolution fails (missing scope keys, null access). Useful for
debugging template expressions. Off by default for performance.

**Helper**: `resolve(path, scope)` provides a simple dot-notation path resolver
for custom directives that need safe property traversal.

### Structural Directives

- **js-if**: Replaces the element with a comment anchor. On truthy, clones the
  template and walks the clone. On falsy, runs cleanups and removes the clone.
  The template has `js-if` removed to prevent re-triggering.

- **js-for**: Parses `"item in list"` expression. Uses start/end comment
  anchors. On each update, removes all old nodes (with cleanup) and creates
  fresh clones with child scopes containing `item` and `$index` signals.

- **js-scope**: Evaluates the expression to produce a data object, wraps it
  in `reactiveScope()`, creates a child scope via `Object.create(parentScope)`,
  removes the attribute, and re-walks the element with the new scope. Nested
  `js-scope` elements inherit parent scope properties via the prototype chain.

### Auto-Init

When loaded as a classic `<script>` with the `init` attribute, Signet
automatically discovers and mounts all top-level `[js-scope]` elements:

```html
<script src="signet.js" defer init></script>

<div js-scope="{ count: 0 }">
  <span js-text="count"></span>
  <button js-on:click="count++">+1</button>
</div>
```

The `defer` attribute ensures the DOM is parsed before the script executes.
Nested `[js-scope]` elements are skipped during auto-init (they are handled
by the parent's walk). In ESM modules `document.currentScript` is `null`,
so auto-init does not fire — use `createApp({}).mount('[js-scope]')` instead.

## Development Commands

```bash
# Run tests
npm test
# or: node --test test/signet.test.js

# Run property-based tests
node --test test/pbt.test.js

# Run benchmarks
npm run bench
# or: node bench/benchmark.js
```

## Key Design Decisions

1. **Modular architecture**: The library is split into focused modules with
   dependency injection for the evaluator, enabling tree-shaking.

2. **Two entry points**: `src/signet.js` (CSP-safe, default) and
   `src/signet-unsafe.js` (uses `new Function()`, smaller bundle). Both
   share all other modules via `createEngine(evaluate)` in `engine.js`.

3. **Directive factory pattern**: Each directive file exports a factory that
   receives `evaluate` and returns the handler. The `createBuiltins(evaluate)`
   aggregator wires them together, enabling tree-shaking of the parser.

4. **ESM only**: The project uses `"type": "module"` in package.json.

5. **No build step**: The source is the distributable. No bundler needed.

6. **linkedom for testing**: Server-side DOM simulation. Some browser APIs
   (like event bubbling nuances) may behave slightly differently.

7. **createApp API**: petite-vue-style builder pattern —
   `createApp(data).store(obj).directive(name, fn).mount('#app')`.
   Directives registered before `.mount()` are available during initial walk.

8. **js-scope + auto-init**: Enables zero-JS interactivity via
   `<script src="signet.js" defer init>` and `<div js-scope="{ ... }">`.

## Testing Guidelines

- Use Node.js native test runner (`node:test`).
- Use linkedom for DOM. Import `parseHTML` and create a fresh document per test.
- All directive behaviors should have at least one positive and one reactive
  update test.
- Structural directives need cleanup verification tests.
- 100% coverage target.

### Property-Based Testing (PBT)

- Uses `fast-check` for randomized input testing of the parser.
- Test file: `test/pbt.test.js` (22 tests across 4 suites).
- Invariants verified:
  - **Idempotency**: Parsing the same expression twice yields identical results.
  - **Completeness**: `resolve()` and `evaluate()` are whitespace-insensitive.
  - **Safety (No-Crash)**: Random ASCII, Unicode, and special-character strings
    never cause unhandled exceptions. The parser returns a value or throws a
    controlled `Expected ...` error.
  - **Nesting Integrity**: Arbitrarily deep dot/bracket paths, nested ternaries,
    array/object literals, and operator precedence remain consistent.
- Run PBT tests: `node --test test/pbt.test.js`

## Common Pitfalls

1. **Scope enumeration**: Always use `for...in` when collecting scope keys
   (not `Object.keys()`). Prototypal inheritance breaks with `Object.keys()`.

2. **js-model expression**: The expression is a property NAME, not a full
   expression. The model handler reads `scope[prop].value` directly, not via
   `evaluate()`, because model needs direct signal access for two-way binding.
   Note: unlike other directives, model bypasses auto-unwrap intentionally.

3. **Template cloning for js-if/js-for**: The template must have the structural
   directive attribute removed BEFORE being used as a clone source, or the
   recursive walk will re-trigger the structural directive infinitely.

4. **Comment anchors**: js-if uses one anchor; js-for uses two (start+end).
   Nodes are inserted `before` the end anchor.

5. **Cleanup ordering**: `runCleanups` processes children depth-first, then
   the element itself. This ensures inner effects dispose before outer ones.

## Future Considerations

- **Select elements in js-model**: `<select>` elements are detected but could
  use more robust handling for `<option>` binding.
- **Key-based reconciliation for js-for**: Currently re-uses DOM nodes via
  in-place signal updates when array length stays the same. A keyed diff
  algorithm would improve reorder performance.
- **SSR support**: The linkedom-based approach already works server-side.
  Consider adding hydration support.
