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
- `src/lib/sample-data/` – deterministic mock data for tasks and datasets
- `src/routes/` – pages; `layout.e2e.ts` and `tables.e2e.ts` hold the end-to-end tests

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

The logic (filtering, sorting, paging) lives in `filtering.ts` without any UI and is covered by unit
tests in `filtering.spec.ts`.

## Conventions

- Component styles are scoped; colours, spacing and focus rings come from the tokens in `app.css`
  (a component only overrides `--focus-ring`, it does not restyle `:focus-visible`).
- Internal links go through `resolve()` from `$app/paths`.
- Breakpoints use range syntax: `@media (width < 760px)`.
