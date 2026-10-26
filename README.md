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
- `src/lib/components/ui/` – reusable pieces: `SearchField`, `Icon` and the icon paths in `icons.ts`
- `src/routes/` – pages; `layout.e2e.ts` holds the layout end-to-end tests

## Conventions

- Component styles are scoped; colours, spacing and focus rings come from the tokens in `app.css`
  (a component only overrides `--focus-ring`, it does not restyle `:focus-visible`).
- Internal links go through `resolve()` from `$app/paths`.
- Breakpoints use range syntax: `@media (width < 760px)`.
