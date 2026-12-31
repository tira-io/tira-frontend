/**
 * Entry point of the data layer for routes: `getDataSource()` creates the data source selected in
 * `src/env.ts`. Routes and components import the model and this module, never an adapter.
 *
 * ```ts
 * export const load: PageLoad = async ({ fetch, params }) => {
 * 	const tira = await getDataSource(fetch);
 * 	const task = await tira.getTask(params.id);
 * 	if (!task) error(404, 'Task not found');
 * 	return { task };
 * };
 * ```
 */
import { browser } from '$app/env';
import {
	TIRA_API_URL,
	TIRA_ARCHIVE_URL,
	TIRA_DATA_FILE,
	TIRA_DATA_SOURCE,
	TIRA_LEGACY_API_URL
} from '$app/env/public';
import { error } from '@sveltejs/kit';
import type { Snapshot } from './adapters/file/snapshot.ts';
import type { AdminService } from './admin-service.ts';
import type { ApiKeyService } from './api-key-service.ts';
import type { AnonymousSubmissionService } from './anonymous-submission-service.ts';
import type { DataSource } from './data-source.ts';
import { DataSourceError, type DataSourceErrorKind } from './errors.ts';
import { SOURCE_FEATURES, type SourceFeatures } from './features.ts';
import { accessToken } from './internal/access-token.ts';
import type { ApiOptions, Fetch } from './internal/http.ts';
import { once, oncePer } from './internal/once.ts';
import type { System } from './model.ts';
import type { RegistrationService } from './registration-service.ts';
import type { RunService } from './run-service.ts';
import type { SoftwareReviewService } from './software-review-service.ts';
import type { TeamRegistrationService } from './team-registration-service.ts';
import type { SearchService } from './search-service.ts';
import type { SessionService } from './session-service.ts';
import type { SoftwareService } from './software-service.ts';
import type { SubmissionService } from './submission-service.ts';

export type { AdminService } from './admin-service.ts';
export * from './api-key-service.ts';
export type { AnonymousSubmissionService } from './anonymous-submission-service.ts';
export type { RegistrationService } from './registration-service.ts';
export type { RunService } from './run-service.ts';
export type { SoftwareReviewService } from './software-review-service.ts';
export type { TeamRegistrationService } from './team-registration-service.ts';
export type { SoftwareService } from './software-service.ts';
export type { DataSource } from './data-source.ts';
export { DataSourceError, type DataSourceErrorKind } from './errors.ts';
export type { Fetch } from './internal/http.ts';
export type * from './model.ts';
export type * from './search-service.ts';
export { SEARCH_KINDS } from './search-service.ts';
export type * from './submission-service.ts';
export type * from './session-service.ts';
export { GUEST, safeReturnPath } from './session-service.ts';

/**
 * Data from a file is static, so pages are prerendered at build time. Data from an API is loaded
 * by the browser when a page opens (the build is a single-page app).
 */
export const isStatic = TIRA_DATA_SOURCE === 'file';

/** What the configured source normally provides; for shaping loading placeholders only. */
export const expectedFeatures: SourceFeatures = SOURCE_FEATURES[TIRA_DATA_SOURCE];

/** A value from `load` that is either there already or still loading. Render it with `{#await}`. */
export type Streamed<T> = T | Promise<T>;

/**
 * Combines streamed values. Synchronous if all are there already (prerendered pages render their
 * content, not their loading state); otherwise a promise of all of them.
 */
export function combineStreamed<T extends Record<string, unknown>>(values: {
	[K in keyof T]: Streamed<T[K]>;
}): Streamed<T> {
	const entries = Object.entries(values);
	if (!entries.some(([, value]) => value instanceof Promise)) return values as T;
	return Promise.all(entries.map(async ([key, value]) => [key, await value])).then(
		(resolved) => Object.fromEntries(resolved) as T
	);
}

/**
 * Returns the data of a `load` function so the page can open before it has arrived:
 *
 * - API sources: the promises are returned as they are (SvelteKit "streaming with promises"). The
 *   page renders at once and shows its loading state until they settle.
 * - File source: the values are awaited, so prerendered pages contain the content, not a skeleton.
 *
 * Rejections are marked as handled here; the page's `{:catch}` shows them.
 *
 * ```ts
 * return streamed({ task: tira.getTask(id).then((task) => task ?? error(404, 'Task not found')) });
 * ```
 */
export async function streamed<T extends Record<string, unknown>>(promises: {
	[K in keyof T]: Promise<T[K]>;
}): Promise<{ [K in keyof T]: Streamed<T[K]> }> {
	const entries = Object.entries(promises) as [keyof T, Promise<T[keyof T]>][];
	if (isStatic) {
		return Object.fromEntries(
			await Promise.all(entries.map(async ([key, promise]) => [key, await promise]))
		) as { [K in keyof T]: T[K] };
	}
	// Without a handler, a rejection that settles before the page subscribes is reported as unhandled.
	for (const [, promise] of entries) promise.catch(() => {});
	return promises;
}

/**
 * Creates the configured data source. In a `load` function, pass SvelteKit's `fetch`: it
 * resolves relative URLs and reuses responses during hydration.
 *
 * Failures reject with a SvelteKit `HttpError`, so they render the error page with a fitting
 * status (404, 503, …) instead of a generic 500.
 */
export async function getDataSource(fetch: Fetch = globalThis.fetch): Promise<DataSource> {
	lastReadFromArchive = readsFromArchive();
	const { create, systemsUrl } = await loadDataSource(lastReadFromArchive);
	return withHttpErrors(create(fetch), systemsUrl);
}

/** `TIRA_ARCHIVE_URL` is set and the source is an API: visitors who are not signed in use it. */
export const archiveEnabled = TIRA_ARCHIVE_URL !== '' && TIRA_DATA_SOURCE !== 'file';

/** Calls `listener` when somebody signs in or out in this browser. Returns a function that ends this. */
export const onSignInChange = accessToken.onChange;

/** Whether the data comes from the archive: for visitors who are not signed in. */
function readsFromArchive(): boolean {
	return archiveEnabled && browser && !accessToken.current();
}

/** What the last load of a page used: `true` for the archive, `undefined` before any load. */
let lastReadFromArchive: boolean | undefined;

/**
 * Whether the page shows the archive although somebody has signed in since, or the live system after
 * they signed out. Everything on it has to be loaded again then.
 */
export function isDataOutdated(): boolean {
	return lastReadFromArchive !== undefined && lastReadFromArchive !== readsFromArchive();
}

/**
 * How to call the current API: with the access token, like the v1 API, and never with cookies. The
 * API knows nobody without a token; it ignores the forum session and any `X-Disraptor-*` header.
 */
function legacyApi(fetch: Fetch): ApiOptions {
	return { baseUrl: TIRA_LEGACY_API_URL, fetch, credentials: 'omit', accessToken };
}

/**
 * Creates the submission service of the configured source, for the actions of the submit wizard.
 * Unlike `getDataSource()`, it does not turn failures into `HttpError`: call it from event
 * handlers and show a `DataSourceError` next to the action instead of replacing the page.
 */
export async function getSubmissionService(
	fetch: Fetch = globalThis.fetch
): Promise<SubmissionService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacySubmissionService } =
			await import('./adapters/legacy/legacy-submission-service.ts');
		return createLegacySubmissionService(legacyApi(fetch));
	}
	const [{ createDemoSubmissionService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-submission-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoSubmissionService(snapshot.viewer, snapshot.registrationRequired);
}

/**
 * Creates the admin service of the configured source, for the Admin area of a task. Like
 * `getSubmissionService()`, failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getAdminService(fetch: Fetch = globalThis.fetch): Promise<AdminService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacyAdminService } = await import('./adapters/legacy/legacy-admin-service.ts');
		return createLegacyAdminService(legacyApi(fetch));
	}
	return demoAdminService();
}

/** The demo keeps its changes in memory, so every caller must get the same service. */
const demoAdminService = once(async () => {
	const [{ createDemoAdminService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-admin-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoAdminService(snapshot);
});

/**
 * Creates the registration service of the configured source, for registering a team for a task.
 * Like `getSubmissionService()`, failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getRegistrationService(
	fetch: Fetch = globalThis.fetch
): Promise<RegistrationService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacyRegistrationService } =
			await import('./adapters/legacy/legacy-registration-service.ts');
		return createLegacyRegistrationService(legacyApi(fetch));
	}
	return demoRegistrationService();
}

/**
 * Creates the service for the details a team gave when it registered. Like the other services,
 * failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getTeamRegistrationService(
	fetch: Fetch = globalThis.fetch
): Promise<TeamRegistrationService> {
	if (TIRA_DATA_SOURCE === 'file') return demoTeamRegistrationService();
	const { createV1TeamRegistrationService } =
		await import('./adapters/v1/v1-team-registration-service.ts');
	return createV1TeamRegistrationService({ baseUrl: TIRA_API_URL, fetch, accessToken });
}

/**
 * Creates the software service of the configured source: a team's Docker and code software,
 * upload groups, jobs and imports. Failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getSoftwareService(
	fetch: Fetch = globalThis.fetch
): Promise<SoftwareService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacySoftwareService } =
			await import('./adapters/legacy/legacy-software-service.ts');
		return createLegacySoftwareService(legacyApi(fetch));
	}
	return demoSoftwareService();
}

/**
 * Creates the run service of the configured source: a team's runs, their reviews and actions.
 * Failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getRunService(fetch: Fetch = globalThis.fetch): Promise<RunService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacyRunService } = await import('./adapters/legacy/legacy-run-service.ts');
		return createLegacyRunService(legacyApi(fetch));
	}
	return demoRunService();
}

/**
 * Creates the service for anonymous uploads and claiming them. Failures are `DataSourceError`s,
 * not `HttpError`s.
 */
export async function getAnonymousSubmissionService(
	fetch: Fetch = globalThis.fetch
): Promise<AnonymousSubmissionService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacyAnonymousSubmissionService } =
			await import('./adapters/legacy/legacy-anonymous-submission-service.ts');
		return createLegacyAnonymousSubmissionService(legacyApi(fetch));
	}
	return demoAnonymousSubmissionService();
}

/* The demo services keep their changes in memory, so every caller must get the same one. */
const demoRegistrationService = once(async () => {
	const [{ createDemoRegistrationService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-registration-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoRegistrationService(snapshot);
});

const demoTeamRegistrationService = once(async () => {
	const { createDemoTeamRegistrationService } =
		await import('./adapters/file/demo-team-registration-service.ts');
	return createDemoTeamRegistrationService();
});

/**
 * Creates the service for the automatic reviews of a software (TIRA admins only). Like the other
 * services, failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getSoftwareReviewService(
	fetch: Fetch = globalThis.fetch
): Promise<SoftwareReviewService> {
	if (TIRA_DATA_SOURCE === 'file') {
		const { createDemoSoftwareReviewService } =
			await import('./adapters/file/demo-software-review-service.ts');
		return createDemoSoftwareReviewService();
	}
	const { createLegacySoftwareReviewService } =
		await import('./adapters/legacy/legacy-software-review-service.ts');
	return createLegacySoftwareReviewService(legacyApi(fetch));
}

const demoSoftwareService = once(async () => {
	const [{ createDemoSoftwareService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-software-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoSoftwareService(snapshot);
});

const demoRunService = once(async () => {
	const [{ createDemoRunService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-run-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoRunService(snapshot);
});

const demoAnonymousSubmissionService = once(async () => {
	const [{ createDemoAnonymousSubmissionService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-anonymous-submission-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoAnonymousSubmissionService(snapshot);
});

/**
 * Creates the session service of the configured source: who is signed in, signing in and out.
 * Like `getSubmissionService()`, failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getSessionService(fetch: Fetch = globalThis.fetch): Promise<SessionService> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createV1SessionService } = await import('./adapters/v1/v1-session-service.ts');
		return createV1SessionService({ baseUrl: TIRA_API_URL, fetch, accessToken });
	}
	const [{ createDemoSessionService }, snapshot] = await Promise.all([
		import('./adapters/file/demo-session-service.ts'),
		loadSnapshot(TIRA_DATA_FILE)
	]);
	return createDemoSessionService(snapshot.viewer);
}

/**
 * The API keys and sessions of the signed-in user, or `undefined` for a demo without a signed-in `viewer`.
 * The demo keeps them in memory. Like `getSessionService()`, it talks to the v1 API for every other source.
 */
export async function getApiKeyService(
	fetch: Fetch = globalThis.fetch
): Promise<ApiKeyService | undefined> {
	if (TIRA_DATA_SOURCE === 'file') {
		const [{ createDemoApiKeyService }, { withGroups }, snapshot] = await Promise.all([
			import('./adapters/file/demo-api-key-service.ts'),
			import('./adapters/file/demo-session-service.ts'),
			loadSnapshot(TIRA_DATA_FILE)
		]);
		if (!snapshot.viewer) return undefined;
		return createDemoApiKeyService(withGroups(snapshot.viewer).groups ?? []);
	}
	const { createV1ApiKeyService } = await import('./adapters/v1/v1-api-key-service.ts');
	return createV1ApiKeyService({ baseUrl: TIRA_API_URL, fetch, accessToken });
}

/**
 * The search of the configured source. One for the whole app, so that lists loaded for the search
 * field are there on the search page as well. Only use it in the browser. Like
 * `getSubmissionService()`, failures are `DataSourceError`s, not `HttpError`s.
 */
export async function getSearchService(): Promise<SearchService> {
	return searchService[accessToken.current() ? 'user' : 'guest']();
}

async function createSearchService(): Promise<SearchService> {
	const [{ createListSearchService }, { create }] = await Promise.all([
		import('./adapters/shared/list-search.ts'),
		loadDataSource(readsFromArchive())
	]);
	return createListSearchService(() => create(globalThis.fetch));
}

/** One for guests and one for the user, so a guest's search does not outlive their sign-in. */
const searchService = { guest: once(createSearchService), user: once(createSearchService) };

/**
 * `entries` of a prerendered `[id]` route: the IDs to render at build time. Empty for API sources,
 * because SvelteKit calls `entries` during every build, and those builds must not need the API.
 */
export async function prerenderEntries(
	ids: (source: DataSource) => Promise<string[]>
): Promise<{ id: string }[]> {
	return prerenderParams(async (source) => (await ids(source)).map((id) => ({ id })));
}

/** `prerenderEntries` for routes with several parameters, e.g. `[team]/[system]`. */
export async function prerenderParams<P extends Record<string, string>>(
	params: (source: DataSource) => Promise<P[]>
): Promise<P[]> {
	if (!isStatic) return [];
	return params(await getDataSource());
}

interface LoadedDataSource {
	readonly create: (fetch: Fetch) => DataSource;
	/** Where the source gets the public systems from, for `cachedSystems`. */
	readonly systemsUrl: string;
}

/**
 * Loads the adapters of the configured source, or of the archive in its place.
 *
 * The checks on the build-time constant TIRA_DATA_SOURCE let the bundler drop the unused adapters.
 */
async function loadDataSource(archive: boolean): Promise<LoadedDataSource> {
	if (TIRA_DATA_SOURCE !== 'file') {
		const { createLegacyApiDataSource } = await import('./adapters/legacy/legacy-data-source.ts');
		if (archive) {
			// The archive answers the current API only. It is public: no cookies, no token.
			return {
				create: (fetch) =>
					createLegacyApiDataSource({ baseUrl: TIRA_ARCHIVE_URL, fetch, credentials: 'omit' }),
				systemsUrl: TIRA_ARCHIVE_URL
			};
		}
		const createLegacy = (fetch: Fetch) => createLegacyApiDataSource(legacyApi(fetch));
		if (TIRA_DATA_SOURCE === 'legacy') {
			return { create: createLegacy, systemsUrl: TIRA_LEGACY_API_URL };
		}
		const { createV1ApiDataSource } = await import('./adapters/v1/v1-data-source.ts');
		return {
			create: (fetch) =>
				createV1ApiDataSource({
					baseUrl: TIRA_API_URL,
					fetch,
					accessToken,
					legacy: createLegacy(fetch)
				}),
			systemsUrl: TIRA_LEGACY_API_URL
		};
	}
	const source = await fileSource();
	return { create: () => source, systemsUrl: '' };
}

/** The file never changes while the app runs, so it is read and checked once. */
const fileSource = once(() => createFileSource(TIRA_DATA_FILE));

async function createFileSource(fileName: string): Promise<DataSource> {
	const [{ createFileDataSource }, snapshot] = await Promise.all([
		import('./adapters/file/file-data-source.ts'),
		loadSnapshot(fileName)
	]);
	return createFileDataSource(snapshot);
}

/** Reads and checks a file of `mock-data/` once; the data source and the demo session share it. */
const loadSnapshot = oncePer(readSnapshot);

async function readSnapshot(fileName: string): Promise<Snapshot> {
	const files = import.meta.glob<unknown>('/mock-data/*.json', { import: 'default' });
	const load = files[`/mock-data/${fileName}`];
	if (!load) {
		const available = Object.keys(files).map((path) => path.replace('/mock-data/', ''));
		throw new DataSourceError(
			'invalid-data',
			`TIRA_DATA_FILE: mock-data/${fileName} does not exist. Available: ${available.join(', ') || 'none'}`
		);
	}
	const [{ decodeSnapshot }, json] = await Promise.all([
		import('./adapters/file/snapshot.ts'),
		load()
	]);
	return decodeSnapshot(json, `mock-data/${fileName}`);
}

/**
 * The list of systems is large (about 750 kB from the API) and changes rarely. The pages of
 * systems, teams and single systems all need it, so it is kept for a few minutes instead of being
 * fetched on every navigation. A failure is not kept.
 */
const SYSTEMS_MAX_AGE_MS = 5 * 60_000;
let systemsCache: { source: string; loadedAt: number; systems: Promise<System[]> } | undefined;

/** `source` is the API's URL: the archive and the live system do not share their lists. */
function cachedSystems(source: string, load: () => Promise<System[]>): Promise<System[]> {
	if (
		!systemsCache ||
		systemsCache.source !== source ||
		Date.now() - systemsCache.loadedAt > SYSTEMS_MAX_AGE_MS
	) {
		const systems = load();
		const entry = { source, loadedAt: Date.now(), systems };
		systemsCache = entry;
		systems.catch(() => {
			if (systemsCache === entry) systemsCache = undefined;
		});
	}
	return systemsCache.systems.then((systems) => [...systems]);
}

const STATUS_BY_KIND: Record<DataSourceErrorKind, number> = {
	unauthorized: 401,
	forbidden: 403,
	'not-found': 404,
	network: 503,
	server: 502,
	'invalid-response': 502,
	'unexpected-status': 502,
	'invalid-data': 500
};

/**
 * Turns a `DataSourceError` into a SvelteKit `HttpError` with a fitting status. The problem
 * details travel along as `App.Error`, so the error page can show the backend's title, detail and
 * request ID.
 */
function toHttpError(reason: unknown): never {
	if (reason instanceof DataSourceError) {
		const { title, detail, requestId } = reason.problem ?? {};
		error(STATUS_BY_KIND[reason.kind], {
			message: reason.message,
			kind: reason.kind,
			title,
			detail,
			requestId
		});
	}
	throw reason;
}

function withHttpErrors(source: DataSource, sourceUrl: string): DataSource {
	return {
		listTasks: () => source.listTasks().catch(toHttpError),
		getTask: (id) => source.getTask(id).catch(toHttpError),
		listDatasets: () => source.listDatasets().catch(toHttpError),
		listTaskDatasets: (taskId) => source.listTaskDatasets(taskId).catch(toHttpError),
		getDataset: (id) => source.getDataset(id).catch(toHttpError),
		getStatistics: () => source.getStatistics().catch(toHttpError),
		getLeaderboard: (taskId, datasetId) =>
			source.getLeaderboard(taskId, datasetId).catch(toHttpError),
		listSystems: () => cachedSystems(sourceUrl, () => source.listSystems()).catch(toHttpError),
		getSystem: (team, name) => source.getSystem(team, name).catch(toHttpError),
		listEvents: () => source.listEvents().catch(toHttpError),
		listPublications: () => source.listPublications().catch(toHttpError),
		listEventPublications: (eventId) => source.listEventPublications(eventId).catch(toHttpError),
		listIrComponents: () => source.listIrComponents().catch(toHttpError),
		getIrComponentSnippet: (id) => source.getIrComponentSnippet(id).catch(toHttpError)
	};
}
