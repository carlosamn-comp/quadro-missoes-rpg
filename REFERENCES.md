# References

- [React: `<select>`](https://react.dev/reference/react-dom/components/select) — controlled native select, accessible label, and state-based reset after successful submission.
- [Testing Library: `selectOptions`](https://testing-library.com/docs/user-event/utility/#selectoptions-deselectoptions) — selecting difficulty options through user interactions in component tests.
- [Vitest 4: `fileParallelism`](https://v4.vitest.dev/config/fileparallelism) — serial test-file execution to avoid intermittent component import failures on Windows.
- OpenCode AI conversations — test-first implementation of optional quest difficulty in the API and creation form; generated session history is recorded in `.opencode/logs/session.jsonl`.
- [Zod: objects and refinements](https://zod.dev/api) — optional PATCH fields, stripping unknown keys before checking for an empty update, and shared text validation without PATCH defaults.
- [Drizzle ORM: SQL update](https://orm.drizzle.team/docs/update) — updating supplied fields with a single filtered `UPDATE ... RETURNING`; undefined values leave columns untouched.
- [PostgreSQL 14: character types](https://www.postgresql.org/docs/14/datatype-character.html) — NUL cannot be stored in text columns, so requests must reject it before querying the database.
- [MDN: `String.prototype.isWellFormed()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/isWellFormed) — detecting unpaired UTF-16 surrogates before the database driver can replace them.
- [React: reacting to input with state](https://react.dev/learn/reacting-to-input-with-state) — disabling quest advancement while saving and rendering request errors from hook state.
- [Testing Library: `rerender`](https://testing-library.com/docs/react-testing-library/api/#rerender) — supplying refreshed quest data in board tests while preserving the mounted component's state.
- [Vitest 4: mock functions](https://v4.vitest.dev/api/mock) — controlling successful, failed and pending quest updates in test-first datasource, hook and board coverage.
- [React: you might not need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — calculating player progress directly from loaded quests during rendering to keep the HUD synchronized with refreshed API data.
- [Testing Library: attribute and style matchers](https://github.com/testing-library/jest-dom#tohavestyle) — checking that the XP bar's ARIA values and percentage width match the displayed progress.
- OpenCode AI conversations — tests written and run before implementing player progress, covering level boundaries, API-provided rewards, and HUD updates after resolving a quest.
- [GitHub Actions: workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) — push and pull request triggers, read-only repository permissions, and branch-scoped concurrency for the Continuous integration bonus.
- [GitHub Actions: setting an output parameter](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#setting-an-output-parameter) — passing the Bun version read from `engines.bun` to the setup action through `GITHUB_OUTPUT`.
- [Setup Bun](https://github.com/oven-sh/setup-bun) — configuring the Bun runtime with an explicit version instead of the action's `packageManager`-first fallback.
