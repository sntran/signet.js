# Signet.js Examples

## Task Manager (`index.html`)

A fully interactive task manager demonstrating every Signet.js directive and feature:

| Directive | Usage in example |
|-----------|-----------------|
| `js-scope` | Inline counter section with nested scope inheritance |
| `js-text` | Stats, task text, counter values, time-of-day greeting |
| `js-on` | Click handlers, `.prevent` on form submit, `.stop` on delete button |
| `js-show` | "Clear done" button appears only when completed tasks exist |
| `js-if` | Empty state message when no tasks match the filter |
| `js-for` | Task list rendering with `$index` for toggle/remove |
| `js-model` | Text input (new task), `<select>` (priority picker) |
| `js-bind` | Dynamic classes (theme, active filter, priority badge), `disabled`, `checked` |
| `js-once` | Session start timestamp (never re-evaluates) |
| `js-cloak` | App container hidden until Signet mounts |
| `js-ref` | Task input element reference |
| Computed properties | `filteredTasks`, `total`, `doneCount`, `activeCount`, `progress` |
| Nested `js-scope` | Child counter inheriting parent's `step` value |
| `createApp` | Builder pattern with `.mount('#app')` |

### Running the example

Serve the project root with any static file server:

```bash
# Using npx (Node.js)
npx serve .

# Using Python
python3 -m http.server

# Using PHP
php -S localhost:8000
```

Then open [http://localhost:3000/examples/](http://localhost:3000/examples/) (port may vary by server).

> **Note:** The example imports from `../src/signet.js` so it must be served from the project root, not the `examples/` folder directly.
