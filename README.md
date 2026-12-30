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
- `src/lib/components/search/` – `SearchBox` (the header's search field with suggestions) and
  `SearchResults` (the page `/search`); `Searcher` holds the state of both
- `src/lib/components/button/` and `link/` – `Button` (action or link) and `Link` (typed internal link)
- `src/lib/components/icons/` – `Icon` and the icon paths in `icons.ts`
- `src/lib/components/table/` – the data table, see below
- `src/lib/components/header/`, `tabs/` and `section/` – the parts pages share: `EntityHeader` (title,
  key figures and buttons), `LinkTabs` and `PageSection`
- `src/lib/components/events/` and `publications/` – the parts of the Events and Publications pages;
  what they derive from the data is in `src/lib/events/`
- `src/lib/components/team/` – the team's Submissions area of a task (`/tasks/[id]/submissions`:
  Docker and code software, run uploads, jobs, registry, imports), sharing its data through
  `TeamState` like the Admin area does through `AdminState`
- `src/lib/components/runs/` – a team's runs (`TeamRunsPanel`) and the dialogs to inspect, review,
  reproduce and read the `ir_metadata` of a run, also used on the leaderboard
- `src/lib/components/registration/` and `claim/` – registering a team (from the task's Register
  button) and claiming an anonymous upload (`/claim#<id>`: the secret ID stays in the hash, so it
  never reaches a server; the client's links to `/claim-submission/<id>` forward there)
- `src/lib/data/` – the data layer: domain model and data sources, see below
- `src/env.ts` – the settings (environment variables), e.g. which data source to use
- `data/` – the events, publications and event logos, for every data source
- `mock-data/` – JSON data for the `file` data source
- `src/routes/` – pages; the `*.e2e.ts` files next to them hold the end-to-end tests

## Data sources

The UI works with one API-independent model (`src/lib/data/model.ts`: `Task`, `Dataset`,
`TiraEvent`, `Publication`, `PlatformStatistics`) and gets it from a `DataSource` (`src/lib/data/data-source.ts`). Three
implementations translate their backend into that model, so pages never see an API format:

| `TIRA_DATA_SOURCE` | Reads                                                                         | Rendering                           |
| ------------------ | ----------------------------------------------------------------------------- | ----------------------------------- |
| `file` (default)   | `mock-data/<TIRA_DATA_FILE>` (domain model as JSON)                           | prerendered at build (GitHub Pages) |
| `legacy`           | current TIRA API                                                              | single-page app, loads at runtime   |
| `v1`               | [TIRA REST API v1][v1]: tasks, datasets, counts; the current API for the rest | single-page app, loads at runtime   |

[v1]: https://docs.tira.io/development/specification/restapi/index.html

The two APIs are on different servers: `TIRA_API_URL` is the v1 API (`https://api.tira.io`),
`TIRA_LEGACY_API_URL` the current one; both are `https://api.tira.io` in production. Both API sources need both, because
**everybody signs in through the v1 API**. It returns an access token, and whoever has one is signed
in, on both APIs. The current API knows nobody without a token (no cookies, no forum session).
See "Sign-in" in [docs/deployment.md](docs/deployment.md#sign-in).

Set the variables in `.env` (see `.env.example`) or the environment, e.g.:

```sh
TIRA_DATA_SOURCE=legacy TIRA_API_URL=https://api.tira.io TIRA_DEV_PROXY=https://forum.tira.io npm run dev
```

`TIRA_DEV_PROXY` forwards the paths of the current API from the dev server to the backend: `/api`,
`/v1`, `/session`, `/info`, `/health` and what it answers elsewhere, e.g. `/task` for uploads and
`/publish` for runs (the full list is in `vite.config.ts`). So the browser needs no CORS setup. Leave
`TIRA_LEGACY_API_URL` empty then. The v1 API allows every origin and needs no proxy.
Invalid settings fail the build with a message.

With `TIRA_ARCHIVE_URL` (e.g. `https://archive.tira.io`; it answers the current API, with CORS for the
frontend), visitors who are not signed in read all data from the archive, without cookies. Signed-in
users, and every action (submit, admin), use the live system. Signing in or out loads the page's data
again from the other one. Empty (default): everyone uses the live system.

**Production** is a static build on a subdomain of the forum's site (`www.tira.io`): pages without
parameters are HTML files, everything else is served by the SPA fallback `404.html`. Web server
headers, backend settings (CORS, `CSRF_TRUSTED_ORIGINS`, `TIRA_FRONTEND_URL`), where the access token
is stored and the build workflow: see [docs/deployment.md](docs/deployment.md).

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

**Events and publications** are two files, `data/events.json` and `data/publications.json`, and
the event logos in `data/logos/`, which every source reads (`adapters/shared/events.ts`): neither
API has them, and they change rarely. They are part of the build, so a change needs a new deployment. They
are checked like the mock data, and `events.spec.ts` checks the files themselves. Once an API offers
them, its adapter replaces `eventsFromFiles` with requests.

Events need `id`, `name` and `year`, publications `id`, `title` and `year`; an event's paper
counts follow from the publications. `tasks` are task IDs of the API; tasks it does not know are left
out of the event. Each file is a list (shown together here):

```json
{
	"events": [
		{
			"id": "pan-clef-2025",
			"name": "PAN @ CLEF 2025",
			"year": 2025,
			"series": "PAN",
			"venue": "CLEF",
			"dates": { "start": "2025-09-09", "end": "2025-09-12" },
			"location": { "city": "Madrid", "country": "Spain" },
			"website": "https://pan.webis.de/clef25/pan25-web/index.html",
			"logo": "logo-clef25.webp",
			"tasks": ["multi-author-writing-style-analysis-2025"]
		}
	],
	"publications": [
		{
			"id": "overview-of-pan-2025",
			"title": "Overview of PAN 2025",
			"year": 2025,
			"venue": "PAN @ CLEF 2025",
			"citesTira": true,
			"events": [{ "id": "pan-clef-2025", "relation": "overview" }],
			"links": { "doi": "https://doi.org/…" }
		}
	]
}
```

`relation` is `overview`, `participant` or `citing`; every event a publication names must exist in
`events.json`. `links` can have `pdf`, `ir-anthology`, `dblp`, `doi` and `openalex`. `logo` names a
file in `data/logos/`; the app serves it itself, under a name with a hash of its content, so pages
load no images from other sites. An SVG logo must not contain scripts.

All of it comes from the TIRA publications bundle (`build_publications_package.py` in the
corpus-tira-integration repository) and is replaced as a whole when the bundle changes:

```sh
npm run import:events -- path/to/data/tira_publications.json [path/to/logos]
```

The logos default to `../logos` next to the JSON file, as in the bundle. Raster logos are scaled
down to the size the event page shows them at and stored as WebP (with `sharp`). The script takes
over only what the bundle says and stops at values it does not expect; publications without a year
are left out and listed. Edit the bundle rather than the files, or an import loses the change.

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
the counts of the lists. A task can restrict how participants submit with `submissionOptions` (format in
`adapters/shared/submission-options.ts`); `query-segmentation-2025` in `default.json` is an example.

**Adding a field or endpoint:** extend the model, then every adapter (`adapters/legacy`,
`adapters/v1`, `adapters/file`) and its tests.

**Services for the signed-in user.** `DataSource` only reads public data, and its failures become
error pages. What a user does goes through services that reject with a `DataSourceError`, to be
shown next to the action. Each has a demo (`file`) implementation and one for both API
sources: the session uses the v1 API, everything else the current one, because v1 has no endpoints
for it yet.

| Factory (`#lib/data/index.ts`)    | Interface                         | What for                                                     |
| --------------------------------- | --------------------------------- | ------------------------------------------------------------ |
| `getSessionService()`             | `session-service.ts`              | who is signed in, signing in and out                         |
| `getSubmissionService()`          | `submission-service.ts`           | the submit wizard: access, CLI token, uploading runs, models |
| `getRegistrationService()`        | `registration-service.ts`         | registering a team for a task                                |
| `getSoftwareService()`            | `software-service.ts`             | a team's Docker/code software, upload groups, jobs, imports  |
| `getRunService()`                 | `run-service.ts`                  | a team's runs, reviews, publishing, blinding, run details    |
| `getAnonymousSubmissionService()` | `anonymous-submission-service.ts` | anonymous uploads and claiming them for a team               |
| `getAdminService()`               | `admin-service.ts`                | the Admin area of a task                                     |
| `getSearchService()`              | `search-service.ts`               | the search over tasks, systems and datasets, for everyone    |

No API can search, so every source loads the three lists once and ranks them in the browser
(`adapters/shared/list-search.ts`, `internal/ranking.ts`).

Every request to the current API gets its address and credentials from one function, `legacyApi()` in
`src/lib/data/index.ts`: the place to change once that API accepts the access token.

Which legacy endpoint (E1–E73) each method uses, and what replaces it in v1, is listed in
[docs/legacy-endpoint-mapping.md](docs/legacy-endpoint-mapping.md).

## Data table

`Table.svelte` is generic: pass `columns`, `rows` and a `rowKey`, and render special cells with the
`cell` snippet.

- **Compact:** 28px rows, sticky header, full width with `.container--fluid`; inside
  `GrowingContent`, the page grows beyond its usual width before text in a table has to wrap.
  `wrap` lets long text (e.g. titles of papers) take several lines.
- **Long lists:** all rows are shown by default. `pageSize={25}` splits them into pages; `limit={20}`
  shows the first ones with a button for the rest, or with a link to another page (`more`).
- **One search bar:** type to search all columns, or filter a single column. Every filter becomes a
  pill; Backspace removes the last one.
  - `host:PAN` filters a column (the column name can be shortened: `sub:>100`), enum columns suggest
    their values.
  - Number columns understand `>10`, `>=10`, `<5`, `=3` and ranges like `10..50`.
  - Several words must all match; case and diacritics are ignored.
  - Exact values of the same column are alternatives (`Host: PAN` or `Host: Webis`); all other filters
    must match together.
- **Filters outside the table:** bind `filters` and change them with `toFilter` and `toggleFilter`, as
  `PublicationFilters` does. A `hidden` column can be filtered and sorted without being shown, and a
  column with `values` matches each of its values.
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
