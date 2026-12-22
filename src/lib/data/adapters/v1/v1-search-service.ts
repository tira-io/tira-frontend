/**
 * `SearchService` for the TIRA 1.0 REST API: the backend searches, one request for all kinds. The
 * endpoint is a proposal (docs/v1-proposal/search.md). While the backend does not have it, the
 * `fallback` answers instead, so the search works either way.
 */
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	createHttpClient,
	type ApiOptions,
	type QueryParams
} from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import { DATASET_VISIBILITIES, SYSTEM_KINDS, type EntityRef } from '../../model.ts';
import {
	DEFAULT_SEARCH_LIMIT,
	MAX_QUERY_LENGTH,
	SEARCH_KINDS,
	type SearchHits,
	type SearchKind,
	type SearchAnswer,
	type SearchPage,
	type SearchService
} from '../../search-service.ts';
import { wordsOf } from '#lib/text.ts';
import { problemMessage } from './problem.ts';

const V1_SEARCH_ENDPOINTS = {
	/** Q1, with the query `q`, `types`, `limit` and `offset` */ search: '/v1/search'
} as const;

export function createV1SearchService({
	baseUrl,
	fetch,
	fallback
}: ApiOptions & { readonly fallback: SearchService }): SearchService {
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });
	let implemented: boolean | undefined;

	/** The results by kind; `undefined` if the backend has no search. */
	async function request(query: QueryParams) {
		const response = await http.get(V1_SEARCH_ENDPOINTS.search, query);
		if (response.status === 404 || response.status === 501) {
			implemented = false;
			return undefined;
		}
		assertOk(response, problemMessage);
		implemented = true;
		return JsonObject.from(response.body, response.label).object('results');
	}

	return {
		search(query, options = {}) {
			if (implemented === false) return fallback.search(query, options);
			const q = query.trim().slice(0, MAX_QUERY_LENGTH);
			if (wordsOf(q).length === 0)
				return { task: nothing(), system: nothing(), dataset: nothing() };

			const { kinds = SEARCH_KINDS, limit = DEFAULT_SEARCH_LIMIT, offset = 0 } = options;
			const types = kinds.length < SEARCH_KINDS.length ? kinds.join(',') : undefined;
			const results = request({ q, types, limit, offset });
			// Only one fallback search for the three kinds.
			let local: SearchAnswer | undefined;

			async function find<Kind extends SearchKind>(
				kind: Kind,
				key: string,
				toHit: (json: JsonObject) => SearchHits[Kind]
			): Promise<SearchPage<SearchHits[Kind]>> {
				const all = await results;
				if (all) return kinds.includes(kind) ? page(all, key, toHit) : nothing();
				local ??= fallback.search(query, options);
				const answer: SearchPage<SearchHits[Kind]> = await local[kind];
				return answer;
			}

			return {
				task: find('task', 'tasks', toTask),
				system: find('system', 'systems', toSystem),
				dataset: find('dataset', 'datasets', toDataset)
			};
		},

		prepare() {
			if (implemented === false) fallback.prepare();
		}
	};
}

const nothing = async () => ({ total: 0, hits: [] });

function page<Hit>(
	results: JsonObject,
	key: string,
	toHit: (json: JsonObject) => Hit
): SearchPage<Hit> {
	const group = results.object(key);
	const items = group.array('items', (item) => item);
	return {
		total: group.count('total'),
		hits: skipInvalid(
			items,
			(item, path) => toHit(JsonObject.from(item, path)),
			`${group.path}.items`
		)
	};
}

function toTask(json: JsonObject): SearchHits['task'] {
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		organizer: json.has('organizer') ? toRef(json.object('organizer')) : undefined,
		year: json.optionalNonEmptyString('year'),
		excerpt: json.optionalNonEmptyString('excerpt')
	};
}

function toSystem(json: JsonObject): SearchHits['system'] {
	return {
		team: json.nonEmptyString('team'),
		name: json.nonEmptyString('name'),
		kind: oneOf(json, 'kind', SYSTEM_KINDS),
		taskIds: json.nonEmptyStrings('taskIds')
	};
}

function toDataset(json: JsonObject): SearchHits['dataset'] {
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		task: toRef(json.object('task')),
		visibility: oneOf(json, 'visibility', DATASET_VISIBILITIES),
		excerpt: json.optionalNonEmptyString('excerpt')
	};
}

const toRef = (json: JsonObject): EntityRef => ({
	id: json.nonEmptyString('id'),
	name: json.nonEmptyString('name')
});

function oneOf<T extends string>(json: JsonObject, key: string, values: readonly T[]): T {
	const value = json.string(key);
	const known = values.find((candidate) => candidate === value);
	if (known) return known;
	throw new DataSourceError(
		'invalid-response',
		`${json.path}.${key}: expected ${values.join(' or ')}, got "${value}"`
	);
}
