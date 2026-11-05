// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		interface PageData {
			/** Label of the current page in the breadcrumb, e.g. a task name. */
			breadcrumb?: string;
			/** Whether the page uses the full width, so the breadcrumb aligns with its content. */
			fluid?: boolean;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
