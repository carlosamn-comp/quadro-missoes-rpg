# Quest Board — Backend

Elysia REST API for the Quest Board challenge: an Nx monorepo with Bun as runtime, package manager and test
runner.

## Stack

- [Bun](https://bun.com/) — runtime, package manager, test runner
- [Elysia](https://elysiajs.com/) — HTTP framework
- [Drizzle](https://orm.drizzle.team/) — ORM (PostgreSQL)
- [Zod](https://zod.dev/) — request/response validation
- [Nx](https://nx.dev/) — monorepo task orchestration

## Setup

```bash
docker compose up -d --wait                         # start the dev + test Postgres containers
bun install                                         # install dependencies for every app/package
cp .env.sample .env                                 # root env: database URL
cp apps/rest-server/.env.sample apps/rest-server/.env   # API env: port, logs, docs, CORS
bun run migrate                                     # apply migrations to the dev database
bun run migrate:test                                # apply migrations to the test database
```

The `.env` files are not versioned; the `.env.sample` files next to them are the starting point. `loadEnv`
(in `@repo/env`) reads the root file first, then lets the app's own file override it, and validates the
result against the app's Zod schema (`apps/rest-server/src/env/env-schema.ts`). Tests use the versioned
`test.env` files instead.

Run the server:

```bash
bun run dev
```

The API is served under `/api/v1`. With `OPEN_API_SCHEMA_VISIBLE=true` (the default in `.env`/`test.env`),
the OpenAPI docs are at `/api/v1/docs`.

`ERROR_DETAILS_VISIBLE=true` adds field-level `details` to validation (422) and unknown-route (404) errors.
Keep it off outside dev/test. Unexpected (500) errors never expose details in the response: look them up in
the log by the `uuid` the response carries.

`CORS_ORIGINS` is a comma-separated list of the origins allowed to call the API from a browser. It defaults to
`http://localhost:4000`, the web app's dev server.

## Testing

```bash
bun run test                                                        # every workspace
bunx nx test @repo/rest-server                                      # just rest-server
bunx nx test @repo/rest-server -t "should create quest"             # filter by test name
bunx nx test @repo/rest-server src/api/quests/quests.post.test.ts   # a single file
```

Tests run against the `test` Postgres container (`test.env`), truncated between tests (see
`apps/rest-server/test/`: `RequestMaker`, seeds, checkers).

## Code quality

```bash
bun run lint          # oxlint + oxfmt --check
bun run lint:fix      # oxlint --fix + oxfmt
bun run typecheck     # tsc --noEmit across every workspace
bun run packages:check  # dependency-version consistency (syncpack)
```

## Architecture

Clean Architecture, one feature spanning three layers under `apps/rest-server/src/`:

- **`api/`** — Elysia controllers + Zod payload schemas (presentation)
- **`domain/`** — use cases and business rules, plus pure models in `domain/model/` (application)
- **`data/`** — Drizzle datasources, one file per entity (data)

Controllers call domain use cases, which currently import and call datasources directly. Datasources
map database entities to domain data; `api/` and `data/` never import from each other. XP rules remain
in `domain/`.

## Quests feature

The only feature implemented so far. `GET /quests` (optional `status` and `search` filters, paginated),
`GET /quests/:id`, and `POST /quests` (optional `difficulty`: `easy`, `normal`, or `high`; defaults to
`normal`) — see
[`apps/rest-server/src/api/quests/`](apps/rest-server/src/api/quests/).

`PATCH /quests/:id` partially updates `title`, `description`, `difficulty`, and `status`. It returns
`422` for an empty body or an invalid value, and `404` if the quest does not exist or has been soft-deleted.

### Searching quests (bonus)

`GET /api/v1/quests` accepts an optional `search` query parameter. It matches a substring of the quest's
**title**, case-insensitively, without searching descriptions. SQL pattern characters (`%`, `_`, and
`\`) are escaped before the `ILIKE` query, so they are treated as literal title text.

`QuestsQuery` trims the term and treats an empty or whitespace-only value as no search filter. Nonblank
terms reuse `QuestTitle` validation: at most 200 characters after trimming, well-formed Unicode, visible
content, and no disallowed control characters. Invalid terms return the standard `422` validation error.

Search combines with the optional `status` filter (`open`, `in_progress`, or `resolved`) using **AND**.
Soft-deleted quests are always excluded. `limit` and `offset` then paginate the matching quests in
newest-first order (`createdAt` descending), for example:

```http
GET /api/v1/quests?search=forest&status=open&limit=10&offset=10
```

This skips the first 10 active, open quests whose titles contain `forest` and returns up to 10 more.
The response's `nodes` contain only that page, while `count` is the total number matching both filters
before pagination. `pageInfo` uses the same filtered total, so page boundaries do not include unrelated
or removed quests. Omitting `search` or sending a blank value preserves status filtering and pagination.

The request follows `QuestsController` → `ListQuestsUseCase` → `QuestsDbDatasource.findMany`. The
datasource applies the same title, status, and soft-deletion conditions to the list and count queries;
the use case adds each quest's derived `xpReward`.

`apps/rest-server/src/api/quests/quests.get.test.ts` covers title-only matching, case-insensitivity,
literal pattern characters, trimming and validation, and combined search/status/pagination with filtered
counts and removed quests excluded. Run it with the test database running and migrated:

```bash
bunx nx test @repo/rest-server src/api/quests/quests.get.test.ts
```

### Removing a quest (bonus)

`DELETE /api/v1/quests/:id` removes a quest from the board using soft deletion. It accepts no request
body and uses the same `QuestParams` validation and public `QuestResponse` schema as GET/PATCH.

| Status | Response | Condition |
| --- | --- | --- |
| `200` | The removed quest as JSON, including `xpReward` and `createdAt` | An active quest was removed |
| `404` | `QST_01`: `Missão não encontrada.` | The ID does not exist or the quest was already removed |
| `422` | `VAL_01`: the standard validation error | The ID fails `QuestParams` validation |

The response deliberately uses **200 with a JSON body**: the web app's `apiRequest` calls
`response.json()` for successful responses, so an empty 204 response would break the existing client.
`deletedAt` is internal persistence data and is not added to the public quest response.

The request follows the same layers as PATCH:

1. `api/quests/quests.controller.ts` validates the ID and calls `DeleteQuestUseCase.exec(id)`.
2. `domain/quests/delete-quest.use-case.ts` calls `QuestsDbDatasource.softDeleteById(id)`, throws
   `NotFoundError` with `QuestErrors.NotFound` when no active row was updated, and derives the
   response XP with `withXpReward`.
3. `data/quests/quests.db.datasource.ts` performs a single `UPDATE ... RETURNING`, setting `deletedAt`
   only where the external ID matches and `deletedAt IS NULL`. The existing `updatedAt` update hook
   also advances that timestamp; the row and its quest fields remain stored.

Existing queries exclude removed quests from list results, total counts, and status-filtered
pagination. GET by ID and PATCH return 404 after removal. A second DELETE also returns 404 without
changing the timestamps saved by the first deletion.

### Removal tests

`apps/rest-server/src/api/quests/quests-id.delete.test.ts` covers removal in all three statuses,
the 200 JSON response, retained database rows, and preservation of other quests. It also checks
list/count/filter/pagination exclusion, 404 on subsequent GET/PATCH, missing and already removed IDs,
repeat deletion without timestamp changes, and invalid-ID validation.

Run the focused tests from the repository root with the test database running and migrated:

```bash
bunx nx test @repo/rest-server src/api/quests/quests-id.delete.test.ts
```
