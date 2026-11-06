// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Error {
			/** Technical description, e.g. `GET /v1/tasks: HTTP 502`. Not shown as page text. */
			message: string;
			/** Why the data source failed, if the error comes from it. */
			kind?: import('#lib/data/errors.ts').DataSourceErrorKind;
			/** RFC 9457 `title` sent by the backend. */
			title?: string;
			/** RFC 9457 `detail` sent by the backend. */
			detail?: string;
			/** ID of the failed request, to quote when reporting the problem. */
			requestId?: string;
		}
		// interface Locals {}
		interface PageData {
			/** Label of the current page in the breadcrumb, e.g. a task name. A promise while loading. */
			breadcrumb?: string | Promise<string>;
			/** Whether the page uses the full width, so the breadcrumb aligns with its content. */
			fluid?: boolean;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
