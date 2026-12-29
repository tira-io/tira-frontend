/**
 * What all resources of the v1 API have in common: they are JSON:API documents
 * (https://jsonapi.org/format/), read with the access token and never with cookies.
 *
 * ```json
 * {
 *   "links": { "next": "https://api.tira.io/v1/tasks?include=organizer&page%5Boffset%5D=100" },
 *   "data": [{ "type": "tasks", "id": "t", "attributes": { "name": "T" },
 *     "relationships": { "organizer": { "data": { "type": "organizations", "id": "webis" } } } }],
 *   "included": [{ "type": "organizations", "id": "webis", "attributes": { "name": "Webis" } }]
 * }
 * ```
 */
import { DataSourceError } from '../../errors.ts';
import type { AccessTokenStore } from '../../internal/access-token.ts';
import {
	assertOk,
	createHttpClient,
	type ApiOptions,
	type HttpClient,
	type QueryParams
} from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';

/** The API refuses requests that accept only `application/json` with HTTP 406. */
export const JSON_API_MEDIA_TYPE = 'application/vnd.api+json';

/** The most the API returns at once. */
export const PAGE_SIZE = 100;

export interface V1ApiOptions extends Pick<ApiOptions, 'baseUrl' | 'fetch'> {
	readonly accessToken: AccessTokenStore;
}

export function createJsonApiClient({ baseUrl, fetch, accessToken }: V1ApiOptions): HttpClient {
	return createHttpClient({
		baseUrl,
		fetch,
		accessToken,
		mediaType: JSON_API_MEDIA_TYPE,
		// The API allows every origin, which browsers only accept without cookies.
		credentials: 'omit'
	});
}

export interface Resource {
	readonly id: string;
	readonly attributes: JsonObject;
	/** What the resource belongs to, e.g. the `organizer` of a task; `undefined` if to nothing. */
	related(name: string): RelatedResource | undefined;
}

export interface RelatedResource {
	readonly id: string;
	/** Only there if the request asked for it with `include`. */
	readonly attributes?: JsonObject;
}

/** Reads one resource; `undefined` if there is none, or none the caller may see. */
export async function fetchResource(
	http: HttpClient,
	path: string,
	query?: QueryParams
): Promise<Resource | undefined> {
	const response = await http.get(path, query);
	if (response.status === 404) return undefined;
	assertOk(response);
	const document = JsonObject.from(response.body, response.label);
	return toResource(document.raw('data'), `${response.label}: data`, includedIn(document));
}

/**
 * Reads all pages of a list and converts the resources. Those that `convert` refuses with an
 * `invalid-response` are left out, like in every list (`skipInvalid`).
 */
export async function fetchCollection<T>(
	http: HttpClient,
	path: string,
	query: Readonly<Record<string, string>>,
	convert: (resource: Resource, path: string) => T
): Promise<T[]> {
	const items: T[] = [];
	const requested = new Set<string>();
	let page: Record<string, string> | undefined = { ...query, 'page[limit]': String(PAGE_SIZE) };
	while (page) {
		const key = new URLSearchParams(page).toString();
		if (requested.has(key)) {
			throw new DataSourceError(
				'invalid-response',
				`GET ${path}: the pagination returns to a page it has already sent`
			);
		}
		requested.add(key);

		const response = assertOk(await http.get(path, page));
		const document = JsonObject.from(response.body, response.label);
		const included = includedIn(document);
		items.push(
			...skipInvalid(
				document.array('data', (item) => item),
				(item, itemPath) => convert(toResource(item, itemPath, included), itemPath),
				`${response.label}: data`
			)
		);
		page = nextPage(document);
	}
	return items;
}

/**
 * The query of the next page. Only the query of the link is used: a server behind a proxy may name a
 * host that is not reachable from outside, and the access token must not go to any other host.
 */
function nextPage(document: JsonObject): Record<string, string> | undefined {
	const link = document.optionalObject('links')?.optionalNonEmptyString('next');
	return link ? Object.fromEntries(new URLSearchParams(link.split('?')[1])) : undefined;
}

type Included = ReadonlyMap<string, JsonObject>;

const keyOf = (type: unknown, id: unknown) => JSON.stringify([type, id]);

/** The attributes of the resources that came along, by type and ID. */
function includedIn(document: JsonObject): Included {
	const included = document.raw('included');
	return new Map(
		(Array.isArray(included) ? included : [])
			.filter(isRecord)
			.filter(({ attributes }) => isRecord(attributes))
			.map(({ type, id, attributes }) => [
				keyOf(type, id),
				JsonObject.from(attributes, `${document.path}: included ${type} ${id}`)
			])
	);
}

function toResource(value: unknown, path: string, included: Included): Resource {
	const json = JsonObject.from(value, path);
	return {
		id: json.nonEmptyString('id'),
		attributes: json.object('attributes'),
		related(name) {
			const relationship = json.optionalObject('relationships')?.optionalObject(name);
			const target = relationship?.optionalObject('data');
			if (!target) return undefined;
			const id = target.nonEmptyString('id');
			return { id, attributes: included.get(keyOf(target.string('type'), id)) };
		}
	};
}
