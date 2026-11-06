# Quest Board — Frontend

React/Vite web app for the Quest Board challenge: a single-screen quest board consuming the backend REST
API from `apps/rest-server`. Built on Taqtile's internal React Web template (design system, tooling
conventions), with the GraphQL/Firebase/auth pieces of that template removed — this app talks to a plain
REST API.

## Stack

- [Vite](https://vite.dev/) — dev server and bundler
- [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/) + `tailwind-variants` — styling
- `src/atomic/` — Taqtile's Atomic Design system (Button, text inputs, Typography, Modal, Grid, Loading...)
- [Vitest](https://vitest.dev/) + Testing Library — unit/component tests
- [Storybook](https://storybook.js.org/) — isolated component development

## Setup

Follow the setup in the root [`README.md`](README.md#how-to-run-the-project): it installs the dependencies
of every app (`bun install` at the repo root) and creates `apps/web/.env` from its sample. That file points
the app at the API:

```bash
# apps/web/.env
VITE_API_URL=http://localhost:3000
```

## Running

```bash
bun run dev                      # from the repo root: starts the API (3000) and the web app (4000) together
bunx nx dev @repo/web            # from the repo root: just the web app, at http://localhost:4000
```

Running the web app alone only makes sense when the API is already running: without it, the board shows a
connection error.

## Testing

```bash
bunx nx test @repo/web           # from the repo root
# or, from apps/web/:
bun run test                     # Vitest
bun run storybook                # isolated component development, http://localhost:6006
```

### End-to-end test (Chromium)

After installing workspace dependencies with `bun install` at the repo root, install the browser from
`apps/e2e/`:

```bash
bunx playwright install chromium
```

Then run these commands from the repo root:

```bash
docker compose up -d --wait test
bun run migrate:test
bun run test:e2e
```

The Nx project `@repo/e2e` runs the Playwright suite. Its quest flow creates a uniquely named **Difícil**
quest, clicks **Aceitar missão** and **Selar a vitória**, checks a 50 XP increase, reloads, and verifies
the completed quest and progress persist. It reads the initial level and XP from the board, including
level rollover, so existing test quests do not need to be cleared or seeded. Additional tests cover
theme restoration and rank-based HUD ornaments in both themes at 320, 768, and 1440 px viewport widths.

Playwright starts the API at `http://localhost:3100` with `ENV_FILE=e2e.env` and Vite at
`http://localhost:4100` with `--strictPort`. The versioned `apps/rest-server/e2e.env` points exclusively to
`localhost:5443/quest_board_test`; global setup checks that destination before running the browser tests.
Local runs can reuse an API already running on its E2E port; CI starts its own API. Vite is started for
each run.

In `apps/e2e/playwright.config.ts`, the API's readiness check is an HTTP request to `/api/v1/quests`.
Vite instead uses `wait: { stdout: /ready in/ }`: its startup briefly opens a temporary TCP server to
check the requested port, then waits for that server's `close()` callback before binding the real HTTP
server. A Playwright HTTP probe can connect during that check and keep the temporary server open,
blocking startup until the readiness timeout. Waiting for `ready in`, which Vite prints after
`server.listen()` completes, avoids that connection race. Both servers keep a 60-second startup timeout
and piped stdout/stderr for diagnostics; the suite has zero retries.

The E2E target is uncached and separate from `bun run test`. Run them sequentially locally: the API
suite clears the same test database. To exercise consecutive runs and a level rollover, use
`bun run test:e2e --repeat-each=2`.

Traces and screenshots are retained only on failure under `apps/e2e/test-results/`. The separate E2E
CI job installs Chromium with `--with-deps` and uploads those artifacts only when the job fails.

## Code quality

```bash
bun run typecheck                # tsc -b
```

Lint/format run through the same root-level `oxlint`/`oxfmt` as the backend (`bun run lint` at the repo
root). `src/atomic/` and `.storybook/` are excluded from both — that's Taqtile's own design-system template
code, vendored as-is, not something this project's lint rules should reformat.

## Architecture

Layers under `apps/web/src/`, following Taqtile's internal React Web template conventions — sibling
folders, each with its own path alias:

- **`atomic/`** — the design system: pure, business-rule-free UI components (`atm.*`/`mol.*`/`obj.*`
  prefixes), each with its own `.component.tsx` + `.component.style.tsx` + `.stories.tsx`.
- **`core/http/`** — the REST client (`http-client.ts`, a thin `fetch` wrapper).
- **`domain/model/`** — shared domain types (`quest.model.ts`).
- **`domain/quests/`** — use-case hooks (`use-list-quests.use-case.ts`, `use-create-quest.use-case.ts`,
  `use-update-quest.use-case.ts`, `use-delete-quest.use-case.ts`, `use-search-quests.use-case.ts`) that own
  loading/error state and call the datasource. `use-advance-quest.use-case.ts` composes the update hook
  and manages optimistic status changes and per-quest pending state. The pure
  `calculate-player-progress.ts` function derives the HUD's
  `PlayerProgress` from the complete active quest list, before search, difficulty filtering, or sorting.
- **`data/quests/`** — the quests datasource (`GET /quests`, `POST /quests`, `PATCH /quests/:id`,
  `DELETE /quests/:id`) and the zod schema that validates the response before it's trusted as a `Quest`.
- **`components/quests/`** — the actual screen: `quest-board.page.tsx`, `quest-card.component.tsx`,
  `quest-player-hud.component.tsx`, creation/editing/removal modals, the reusable
  `quest-form.component.tsx`, and presentation helpers (status/difficulty labels, column definitions).

Path aliases (`@atomic`, `@components`, `@core`, `@data`, `@domain`, `@utils`, `@assets`) are configured in
`tsconfig.app.json`/`vite.config.ts` — import through them across folders instead of relative paths.
There's no `@app` alias: the template reserves `src/app` for Expo-Router-style routes, and this app has no
router (a single screen, rendered directly from `App.tsx`).

## Quest board feature

A 3-column kanban board (Pergaminhos Novos / Em Jornada / Lendas Concluídas), one column per real quest
status, with modals to create, edit, and confirm removal of quests. Both status changes and edits are
persisted through `PATCH /api/v1/quests/:id`; removal uses `DELETE /api/v1/quests/:id`. Difficulty can be
chosen at creation and edited later; the XP reward is calculated by the backend. The player HUD shows
the level and XP earned from resolved quests. Status advancement moves the card and updates progress
immediately, then synchronizes with the server (the **Optimistic update** bonus).

### Searching quests (bonus)

The **Buscar missões** field in `QuestBoardToolbar` searches by title through `GET /api/v1/quests?search=...`.
It accepts up to 200 characters. `useSearchQuests` trims the term, waits for a **300 ms debounce**, and
fetches every matching page in batches of 100. Only the complete set of matching IDs is published;
the board intersects those IDs with its current quest objects rather than replacing them with search
response fields. This preserves optimistic statuses and the latest loaded titles, difficulties, and XP.

The last complete result stays visible while a new search is pending. The board shows
**Buscando missões...** during that time and displays request failures in `role="alert"`.
**Nenhuma missão encontrada** appears only after a successful search leaves every column empty,
including when the difficulty selection hides all matches. All three columns remain visible.

Changing the term or refreshing the main list cancels the previous timer/request and ignores obsolete
successes or errors. A refreshed main list repeats the active search, including after editing a title.
Clearing the field restores the loaded quests immediately without another search request, while keeping
the selected difficulties and sort order.

### Filtering by difficulty (bonus)

The **Dificuldade** fieldset has independent **Fácil**, **Normal**, and **Difícil** toggle buttons with
`aria-pressed`. All three start selected. Selecting multiple difficulties includes quests matching any
selected value; turning them all off leaves every column empty, showing **Nenhum pergaminho aqui.**

`filterQuestsByDifficulty` filters locally without mutating the quest list or sending a request.
`QuestBoardPage` applies it after intersecting search IDs, then groups the results by status. Column
counts reflect only the visible cards. The selection stays in place when quests are refreshed.

### Sorting by XP (bonus)

The **Ordenar por** select offers **Mais recentes** (the default), **XP crescente**, and **XP decrescente**.
`sortQuests` returns a copy without mutating the input. **Mais recentes** preserves the received order
from the newest-first API list; XP modes compare the API's `xpReward`, break XP ties by newer
`createdAt`, and preserve received order when both values tie.

Sorting happens locally within each status column, after search and difficulty filtering. The selected
order also applies to refreshed quests and optimistically advanced cards in their destination column.

**Search, difficulty filtering, and sorting change only what the columns show and their card counts.**
They do not change quest data or player progress. XP and level always use the complete active quest
list across all pages, including hidden cards; only resolved quests contribute XP.

### Dark mode (bonus)

The header's **Tema escuro** button toggles the `dark` class on `<html>` and exposes the current choice
through `aria-pressed`. It supports mouse, Space, and Enter activation. `useTheme` saves `dark` or
`light` in local storage under **`quest-board-theme`**.

An inline head script in `apps/web/index.html` restores that class before the stylesheet and React
entrypoint load. The hook reads the already bootstrapped class on its first render rather than
overwriting the saved preference. Without a valid saved `dark` choice, the default is light, even if
the operating system prefers dark mode. If storage access or reading fails, startup falls back to light;
if saving fails, the toggle still works for the current page.

Theme tokens and consumer classes adapt the board, toolbar, quest cards, HUD, and modal forms to both
themes. The theme preference is independent of quest data and progress.

### Changing quest status

The action on each card advances the quest to its next status:

| Current column | Current status | Action | Next status | Destination column |
| --- | --- | --- | --- | --- |
| Pergaminhos Novos | `open` | Aceitar missão | `in_progress` | Em Jornada |
| Em Jornada | `in_progress` | Selar a vitória | `resolved` | Lendas Concluídas |

Resolved quests display "Cantada pelos bardos" instead of an advancement action.

`QuestBoardPage` calls `useAdvanceQuest`, which uses `useUpdateQuest` to send only the new status through
the datasource. For example, accepting a quest sends:

```json
{ "status": "in_progress" }
```

- **On click:** the hook adds a status override keyed by quest ID. Columns, counts, and player progress
  all use the resulting list, so the card and XP change before the PATCH response arrives.
- **While pending:** only that quest's advance, edit, and remove actions are disabled. A synchronous
  per-ID lock also prevents duplicate calls before React renders. Other cards remain interactive,
  including during refetches.
- **On success:** the hook adopts the PATCH response's status and awaits `refetch()`. This read starts
  after the PATCH, so its result is authoritative even if another client has changed the status again.
  Older snapshots cannot undo a pending move. When the read completes, the override and per-ID lock
  are removed; refreshed statuses, titles, descriptions, difficulties, and XP rewards take precedence.
- **On PATCH failure:** the hook removes only the failed quest's override, shows the update error in
  `role="alert"`, and enables retry. Its card, XP, and level return to the underlying server state;
  concurrent changes to other quests and refreshed non-status fields are preserved.
- **On refresh failure or cancellation:** the per-ID lock is released. If no newer list has arrived,
  the confirmed PATCH status stays visible alongside the loading error, with advance, edit, and remove
  enabled. **Tentar de novo** retries synchronization without repeating the PATCH. A later successful
  read replaces the fallback; a failed subsequent PATCH preserves the last confirmed status.

### Editing a quest

1. Click **Editar** on a card. Its accessible name includes the quest title, for example
   `Editar missão: Enfrentar o dragão`, so cards can be distinguished by assistive technology.
2. The board selects that quest and opens `EditQuestModal`. It reuses `QuestForm` with the current title,
   description, and difficulty as `initialValues` and **Salvar alterações** as the submit label.
3. Change the fields and submit. The shared form validates required text, focuses the first invalid
   field, and trims the title and description before submission. The modal calls its own
   `useUpdateQuest` instance with `updateQuest(id, { title, description, difficulty })`.
4. While saving, the submit button is disabled to prevent duplicate submissions. On success, the board
   closes the modal and calls `refetch()` to display the persisted values and backend-calculated XP.
5. If saving fails, the modal remains open, displays the error in `role="alert"`, preserves the edited
   fields, and enables submission again. Closing without saving makes no update request; reopening
   initializes a new edit session from the selected quest's current board data.

The edit payload contains only the three editable form fields, for example:

```json
{
  "title": "Patrulhar a floresta",
  "description": "Proteja os viajantes",
  "difficulty": "easy"
}
```

The modal owns its update loading/error state separately from the board's status-change hook, so edit
errors appear with the form rather than in the board's status-change alert.

### Removing a quest (bonus)

1. Click **Remover** on a card in any column. Its accessible name includes the quest title, for example
   `Remover missão: Enfrentar o dragão`. The callback travels through `QuestColumn` to `QuestBoardPage`.
2. The board selects the quest and opens `DeleteQuestModal`, titled **Remover missão**, showing the
   selected quest's title. **Cancelar**, the close button, or Escape dismisses the confirmation without
   a request before removal starts.
3. Confirm with **Remover missão**. The modal owns a `useDeleteQuest` instance and calls
   `deleteQuest(id)`. The datasource sends DELETE without a request body and validates the returned
   quest with `questSchema`. The API returns **200 with JSON**, matching the existing HTTP client's
   `response.json()` behavior.
4. While removing, the confirm and cancel buttons are disabled, duplicate submissions are prevented,
   and close/Escape attempts keep the modal open until the request finishes.
5. On success, the board records the removed ID locally, closes the modal, and calls `refetch()`. The
   card and its actions disappear immediately, and the HUD derives progress from the remaining quests
   before the read completes. Confirmed removals stay hidden through failed or stale refreshes, while
   unrelated cards remain interactive. The backend keeps the database row with `deletedAt` set; the
   quest is hidden rather than physically erased.

If removal fails, the modal stays open and shows the error in `role="alert"`. The quest and player
progress remain unchanged, and confirmation becomes available for another attempt. The hook preserves
API errors, including `QST_01` for a quest already removed elsewhere, and clears the previous error
when retrying. Closing and reopening the modal starts a new removal session.

### Player progress

`apps/web/src/domain/quests/calculate-player-progress.ts` exports the pure
`calculatePlayerProgress(quests)` function. It accepts a read-only quest array and returns
`{ totalXp, level, levelXp }` without modifying the input:

- **`totalXp`** — the sum of `xpReward` for quests whose status is `resolved`. Open and in-progress
  quests contribute no XP. Rewards come directly from the API; the frontend has no separate
  difficulty-to-XP table.
- **`level`** — `Math.floor(totalXp / 100) + 1`.
- **`levelXp`** — `totalXp % 100`, the progress within the current level.

| Total XP | Level | Displayed XP |
| --- | --- | --- |
| 0 | 1 | 0 / 100 XP |
| 95 | 1 | 95 / 100 XP |
| 100 | 2 | 0 / 100 XP |
| 125 | 2 | 25 / 100 XP |
| 200 | 3 | 0 / 100 XP |

`useListQuests` fetches all pages; `useAdvanceQuest` overlays the pending status changes on that list.
`QuestBoardPage` excludes confirmed removals, calculates progress from the complete remaining list
before search, difficulty filtering, or sorting, and passes it to `QuestPlayerHud` through the
`progress: PlayerProgress` prop. Hidden resolved quests still contribute XP. Progress is derived during
rendering rather than stored in separate state. Resolving a quest immediately updates XP and level;
a failed PATCH rolls both back along with the card. The subsequent refetch confirms the server state
without reloading the page.
Editing a resolved quest's difficulty also recalculates progress from the refreshed API rewards.
Removing a resolved quest reduces total XP as soon as the DELETE succeeds, without waiting for the
refreshed list, and can lower the player's level:

| Total XP before | Removed quest reward | Total XP after | HUD after DELETE |
| --- | --- | --- | --- |
| 75 | 50 | 25 | Nível 1 · 25 / 100 XP |
| 125 | 50 | 75 | Nível 1 · 75 / 100 XP |

Removing an open or in-progress quest does not change XP because only resolved quests contribute.
Cancellation or a failed DELETE also leaves progress unchanged.

For 125 total XP, the HUD shows **Nível 2** and **25 / 100 XP**. Its `progressbar` has
`aria-valuemin={0}`, `aria-valuemax={100}`, and `aria-valuenow={25}`, and the fill is `25%` wide. At an
exact multiple of 100 XP, the level increases and the bar resets to `0%`. During a refetch, the HUD
continues to reflect the loaded quests with their pending or confirmed optimistic status overrides.

### Player HUD ornaments (bonus)

`getLevelRank(level)` is the shared source of rank thresholds for both `getLevelTitle` and the HUD's
decorative frame. The avatar shows the title's initial, and `QuestPlayerHudFrame` adds ornaments as the
player's level increases:

| Level | Rank | Displayed title | Ornaments |
| --- | --- | --- | --- |
| 1 | `recruit` | Recruta | None; the base HUD remains visible |
| 2 | `adventurer` | Aventureiro | Centered top plaque, two small diamonds, and short side stems |
| 3–4 | `hero` | Herói | The plaque and stems, plus four ornate corners |
| 5+ | `legend` | Lenda | The plaque and corners, a complete frame instead of stems, and side/base diamonds |

The frame is derived from the current level on every render, so ornaments also disappear when a
rollback or quest removal lowers the level. They do not grant or modify XP. The SVG/CSS decoration uses
theme tokens, fixed-size plaques/corners, and rank-specific HUD padding to keep it clear of the title
and progress bar at different viewport widths.

The decoration is `aria-hidden="true"`, its SVGs have `focusable="false"`, and the frame uses
`pointer-events: none`. The readable title, level, XP bar, and level-up message remain in the HUD's
separate content layer.

### Flow tests

`apps/web/src/components/quests/quest-board.page.test.tsx` covers optimistic status transitions,
editing, removal, and player progress. Controlled promises verify moves and XP/level changes before
the PATCH settles, rollback and alerts after failure, per-card disabled actions, and independent
concurrent updates in both success/failure response orders. Refresh cases cover stale snapshots,
adopting confirmed server data, keeping unrelated cards interactive, and retrying a failed refresh
without undoing a successful PATCH. Editing tests cover prefilled fields, persistence, duplicate
submission prevention, and errors preserving the form. Removal tests cover cancellation through
Cancel/Escape/close, an open confirmation during a pending request, retry after failure, card
disappearance before refetch, continued interaction with unrelated cards, failed and stale refreshes,
the immediate 75-to-25 and 125-to-75 XP cases, and unchanged XP when removing unresolved quests or when
deletion fails. Removing the last card keeps the empty columns visible while the list refreshes.

`use-advance-quest.use-case.test.tsx` checks same-render duplicate protection, independent per-ID
updates, preserving refreshed fields during rollback, retaining locks until the PATCH settles, and
reconciling the PATCH response's status with the loaded list. Integration cases compose the real list
and advancement hooks to cover a divergent post-PATCH read, unlocking after a failed read, rollback
to the last confirmed status, and an older cancelled refresh settling after a newer successful one.

`calculate-player-progress.test.ts` covers the level boundaries above, sums multiple resolved quests,
ignores unresolved quests, and checks that API rewards are used without mutating the input.
`quest-player-hud.component.test.tsx` checks the displayed level and XP, ARIA values, and percentage
width, including a new level with an empty bar. It also checks each rank's ornaments, their decorative
accessibility attributes, and adding/removing them when the supplied level changes.

The board tests also cover XP sorting and difficulty selections in every column, combinations of both
controls, empty columns, refreshed quests, and unchanged player progress. `quest-board.search.test.tsx`
covers search IDs combined with current quest data, difficulty and sorting, clearing the field,
loading/error/empty states, unchanged progress when searching, and optimistic advancement/rollback.
`use-search-quests.use-case.test.tsx` checks the debounce, all-page collection, cancellation, obsolete
responses, and repeating the search after refreshed quest data arrives. `sort-quests.test.ts` and
`filter-quests-by-difficulty.test.ts` check the pure helpers without mutating their inputs.

`quest-board-header.component.test.tsx` checks theme toggling by mouse and keyboard, persistence,
bootstrapped state in Strict Mode, and failed storage writes/access. The E2E files `theme.spec.ts` and
`player-hud-frame.spec.ts` cover pre-React theme restoration, reloads and storage failures, plus ornament
alignment and separation from content across themes, levels, and viewport widths.

`use-delete-quest.use-case.test.tsx` checks forwarding the ID, the returned quest, loading state,
preservation of API errors, generic errors, and clearing an error when retrying.
`quests.datasource.test.ts` includes DELETE method/path checks, no request body, JSON response
validation, and propagation of a 404 API error. Run these tests from `apps/web/`:

```bash
bun run test src/components/quests/quest-board.page.test.tsx
bun run test src/domain/quests/use-advance-quest.use-case.test.tsx
bun run test src/domain/quests/calculate-player-progress.test.ts
bun run test src/components/quests/quest-player-hud.component.test.tsx
bun run test src/domain/quests/use-delete-quest.use-case.test.tsx
bun run test src/data/quests/quests.datasource.test.ts
```
