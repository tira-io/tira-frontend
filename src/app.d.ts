// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Error {
			/** Technical description*/
			message: string;
			/** Why the data source failed, if the error comes from it. */
			kind?: import('#lib/data/errors.ts').DataSourceErrorKind;
			title?: string;
			detail?: string;
			requestId?: string;
		}

		interface PageData {
			/** Label of the current page in the breadcrumb */
			breadcrumb?: string | Promise<string | undefined>;
			breadcrumbPath?: string;
			/** Whether the page uses the full width, so the breadcrumb aligns with its content. */
			fluid?: boolean;
		}
	}
}

export {};
