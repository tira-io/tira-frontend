import { isStatic } from '#lib/data/index.ts';

// depending on whether the site is using a static file or an actual API endpoint.
export const prerender = isStatic;
export const ssr = isStatic;
