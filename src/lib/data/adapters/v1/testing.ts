/** Test helpers: documents as the v1 API sends them (taken from https://api.tira.io). */
import type { DataSource } from '../../data-source.ts';
import { createAccessTokenStore } from '../../internal/access-token.ts';
import { memoryStorage } from '../../internal/testing.ts';
import { JSON_API_MEDIA_TYPE } from './json-api.ts';

export function jsonApi(document: unknown, status = 200): Response {
	return new Response(JSON.stringify(document), {
		status,
		headers: { 'content-type': JSON_API_MEDIA_TYPE }
	});
}

export const notFound = () =>
	jsonApi(
		{
			errors: [{ detail: 'No Task matches the given query.', status: '404', code: 'not_found' }]
		},
		404
	);

/** A page of a list. `next` is the query of the next page, on a host that nobody outside reaches. */
export function page(
	data: unknown[],
	{ included, next }: { included?: unknown[]; next?: string } = {}
) {
	return jsonApi({
		links: { prev: null, next: next ? `http://tira-backend.cluster.local/v1/x?${next}` : null },
		data,
		...(included && { included }),
		meta: { pagination: { count: data.length, limit: 100, offset: 0 } }
	});
}

export const organization = (id: string, name: string) => ({
	type: 'organizations',
	id,
	attributes: { name, years: '2020-2022', website: 'https://touche.webis.de/' }
});

export const task = (id: string, attributes: object = {}, organizer: string | null = 'touche') => ({
	type: 'tasks',
	id,
	attributes: {
		name: `Task ${id}`,
		synopsis: ' About it. ',
		website: 'https://touche.webis.de/',
		featured: false,
		...attributes
	},
	relationships: {
		organizer: { data: organizer ? { type: 'organizations', id: organizer } : null }
	}
});

export const dataset = (
	id: string | null,
	attributes: object = {},
	taskId: string | null = 'a'
) => ({
	type: 'datasets',
	id,
	attributes: {
		name: `Dataset ${id}`,
		description: '',
		access: 'public',
		chatnoirIndex: null,
		irDatasetsIds: [],
		...attributes
	},
	relationships: { task: { data: taskId ? { type: 'tasks', id: taskId } : null } }
});

/** A token store of its own, holding `token` if there is one. */
export function tokenStore(token?: string) {
	const store = createAccessTokenStore(memoryStorage());
	if (token) store.save(token, 60);
	return store;
}

/** The current API with the given methods; any other fails the test. */
export function legacySource(methods: Partial<DataSource> = {}): DataSource {
	return { getTask: async () => undefined, ...methods } as DataSource;
}
