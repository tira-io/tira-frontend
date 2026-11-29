# TIRA Frontend

SvelteKit (Svelte 5, runes) app with the TIRA layout: header with navigation and global search,
footer, and placeholder pages for `/tasks`, `/datasets`, `/forum`, `/search`, `/imprint` and
`/privacy`.

## Getting started

```sh
npm install
npm run dev
```

## Scripts

| Command             | Purpose                               |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Start the dev server                  |
| `npm run build`     | Production build                      |
| `npm run check`     | Type-check with `svelte-check`        |
| `npm run lint`      | Prettier and ESLint                   |
| `npm run format`    | Format with Prettier                  |
| `npm run test:unit` | Component tests (Vitest browser mode) |
| `npm run test:e2e`  | End-to-end tests (Playwright)         |
| `npm test`          | Unit and e2e tests                    |

## Structure

- `src/app.css` – global styles: design tokens (`:root`), base styles, `.container`, `.sr-only`
- `src/lib/components/layout/` – `Header`, `Footer`, `SkipLink`
- `src/lib/components/search/` – `SearchField`
- `src/lib/components/button/` and `link/` – `Button` (action or link) and `Link` (typed internal link)
- `src/lib/components/icons/` – `Icon` and the icon paths in `icons.ts`
- `src/lib/components/table/` – the data table, see below
- `src/lib/data/` – the data layer: domain model and data sources, see below
- `src/env.ts` – the settings (environment variables), e.g. which data source to use
- `mock-data/` – JSON data for the `file` data source
- `src/routes/` – pages; `layout.e2e.ts` and `tables.e2e.ts` hold the end-to-end tests

## Data sources

The UI works with one API-independent model (`src/lib/data/model.ts`: `Task`, `Dataset`,
`PlatformStatistics`) and gets it from a `DataSource` (`src/lib/data/data-source.ts`). Three
implementations translate their backend into that model, so pages never see an API format:

| `TIRA_DATA_SOURCE` | Reads                                               | Rendering                           |
| ------------------ | --------------------------------------------------- | ----------------------------------- |
| `file` (default)   | `mock-data/<TIRA_DATA_FILE>` (domain model as JSON) | prerendered at build (GitHub Pages) |
| `legacy`           | current TIRA API,                                   | single-page app, loads at runtime   |
| `v1`               | TIRA 1.0 API, `v1 target specification`             | single-page app, loads at runtime   |

Set the variables in `.env` (see `.env.example`) or the environment, e.g.:

```sh
TIRA_DATA_SOURCE=legacy TIRA_DEV_PROXY=https://www.tira.io npm run dev
```

`TIRA_DEV_PROXY` forwards `/api`, `/v1`, `/.well-known`, `/info` and `/health` from the dev server to
the backend, so the browser needs no CORS setup and the session cookie is stored for the dev server.
Invalid settings fail the build with a message.

**Production** is a static build on a subdomain of the API's site (e.g. `app.tira.io` with
`TIRA_API_URL=https://www.tira.io`): pages without parameters are HTML files, everything else is
served by the SPA fallback `404.html`. The session stays an HttpOnly cookie of the API, the backend
checks CSRF, and the frontend takes the CSRF token from a response body. Web server headers,
backend settings (CORS, `CSRF_TRUSTED_ORIGINS`) and the build workflow: see
[docs/deployment.md](docs/deployment.md).

**Using it in a route:** pass SvelteKit's `fetch`. Failures become the matching error page (404, 503,
…) automatically.

```ts
import { getDataSource } from '#lib/data/index.ts';

export const load: PageLoad = async ({ fetch }) => ({
	tasks: await (await getDataSource(fetch)).listTasks()
});
```

**Model rules:** only adapters know wire formats. A field some backend cannot provide is optional
(`undefined` = unknown), and the UI hides it rather than show a wrong value. For example, the v1 API
has no submission counts, so the task table has no Submissions column there.

**Mock data:** `mock-data/*.json` is the model as JSON and is validated on load (unknown values, duplicate
IDs and datasets of unknown tasks fail with the exact path). Add files for other scenarios
(`empty.json` exists) and select them with `TIRA_DATA_FILE`.

```json
{
	"version": 1,
	"statistics": { "taskCount": 1, "datasetCount": 1, "publicSystemCount": 3 },
	"tasks": [
		{
			"id": "pan-2025",
			"name": "PAN 2025",
			"description": "…",
			"type": "standard",
			"organizer": { "id": "pan", "name": "PAN" },
			"website": "https://pan.webis.de/",
			"year": "2025",
			"featured": true,
			"datasetCount": 1,
			"submissionCount": 3
		}
	],
	"datasets": [
		{
			"id": "pan-2025-20250101-test",
			"name": "pan-2025",
			"task": { "id": "pan-2025", "name": "PAN 2025" },
			"visibility": "confidential"
		}
	]
}
```

Only `id`, `name` and (for datasets) `task` and `visibility` are required. `statistics` defaults to
the counts of the lists.

**Adding a field or endpoint:** extend the model, then every adapter (`adapters/legacy`,
`adapters/v1`, `adapters/file`) and its tests. `adapters/contract.spec.ts` checks that every endpoint
an adapter calls exists in its specification.

## Data table

`Table.svelte` is generic: pass `columns`, `rows` and a `rowKey`, and render special cells with the
`cell` snippet.

- **Compact:** 28px rows, 100 rows per page by default (25/50/100/200), sticky header, full width
  with `.container--fluid`.
- **One search bar:** type to search all columns, or filter a single column. Every filter becomes a
  pill; Backspace removes the last one.
  - `host:PAN` filters a column (the column name can be shortened: `sub:>100`), enum columns suggest
    their values.
  - Number columns understand `>10`, `>=10`, `<5`, `=3` and ranges like `10..50`.
  - Several words must all match; case and diacritics are ignored.
- **Links:** a column with `href: (row) => resolve('/tasks/[id]', { id: row.id })` turns its cells
  into real links. The type only accepts what `resolve()` returns. With a custom `cell` snippet, link
  the content yourself using the `href` of the snippet context (e.g. `<Link {href}>…</Link>`).
- **Action button:** `action={{ label: 'New task', icon: add, onclick }}` shows a button right of the
  search bar. Use `href` instead of `onclick` to make it a link. Without `action`, there is no button.
- **Keyboard:** ↑/↓ choose a suggestion, Enter adds it, Esc closes the list, Backspace on an empty
  field removes the last pill.
- **Phones (< 760px):** every table shows its rows as cards, built from the columns: the first
  column is the title (its link covers the card), `enum` columns become badges, `number` columns
  counts ("12 submissions"), other columns lines below the title. A column can choose with
  `card: 'title' | 'line' | 'badge' | 'count' | 'hidden'`, and the title column can add a line with
  `description: (row, previous) => …`. An `action` becomes a floating button. Only the layout in use
  is rendered; the first render is always the table, so prerendered pages hydrate without mismatch.
- **Expandable rows:** pass a `details` snippet and each row gets a disclosure button that shows it
  below the row (inside the card on phones), e.g. the description and files of a dataset.
- **Loading:** `loading` shows placeholder rows (or cards) in the real columns.

The logic (filtering, sorting, paging) lives in `filtering.ts` without any UI and is covered by unit
tests in `filtering.spec.ts`.

## Conventions

- Component styles are scoped; colours, spacing and focus rings come from the tokens in `app.css`
  (a component only overrides `--focus-ring`, it does not restyle `:focus-visible`).
- Internal links go through `resolve()` from `$app/paths`.
- Breakpoints use range syntax: `@media (width < 760px)`.
