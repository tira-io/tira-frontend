import { isStatic } from '#lib/data/index.ts';

// Every page without parameters is an HTML file of its own, so it answers with 200 on a static host.
// With an API, it is an empty shell that loads its data in the browser (`ssr = false`). Pages with
// parameters are only prerendered from a file; with an API, the SPA fallback page serves them.
export const prerender = true;
export const ssr = isStatic;
