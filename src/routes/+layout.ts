import { isStatic } from '#lib/data/index.ts';

// depending on whether the site is using a static file or an actual API endpoint.
// The website is rendered at build time for static files, while it is rendered at runtime for API endpoints.
export const prerender = isStatic;
export const ssr = isStatic;
