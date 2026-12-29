/**
 * `ApiKeyService` for the TIRA REST API v1: the tokens of the signed-in user, which are their API
 * keys and their logins (`/v1/tokens`).
 */
import {
	ApiKeyFieldError,
	SESSION_SCOPE,
	type ApiKey,
	type ApiKeyField,
	type ApiKeyService,
	type NewApiKey
} from '../../api-key-service.ts';
import { DataSourceError } from '../../errors.ts';
import { assertOk } from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import {
	createJsonApiClient,
	fetchCollection,
	type Resource,
	type V1ApiOptions
} from './json-api.ts';

const TOKENS = '/v1/tokens';
const FIELDS: readonly ApiKeyField[] = ['name', 'scopes', 'groups', 'limitedTo', 'expiresAt'];

export function createV1ApiKeyService(api: V1ApiOptions): ApiKeyService {
	const http = createJsonApiClient(api);

	return {
		list: () => fetchCollection(http, TOKENS, {}, (resource) => toApiKey(resource)),

		async create(key) {
			const response = await http.post(TOKENS, {
				body: { data: { type: 'tokens', attributes: attributesOf(key) } }
			});
			if (response.status === 400) {
				const fields = fieldErrors(response.body);
				if (Object.keys(fields).length > 0) {
					throw new ApiKeyFieldError(`${response.label}: HTTP 400 – invalid input`, fields);
				}
			}
			const document = JsonObject.from(assertOk(response).body, response.label);
			const data = document.object('data');
			const created = toApiKey({
				id: data.nonEmptyString('id'),
				attributes: data.object('attributes')
			});
			return { ...created, key: data.object('attributes').nonEmptyString('key') };
		},

		async revoke(id) {
			const response = await http.delete(`${TOKENS}/${encodeURIComponent(id)}`);
			if (response.status !== 404) assertOk(response);
		}
	};
}

/** Only what the user chose: a missing `groups` means none, and a missing `limitedTo` everything. */
function attributesOf({ name, scopes, groups, limitedTo, expiresAt }: NewApiKey) {
	return {
		name,
		scopes,
		expiresAt,
		...(groups && { groups }),
		...(limitedTo && limitedTo.length > 0 && { limitedTo })
	};
}

function toApiKey({ id, attributes }: Pick<Resource, 'id' | 'attributes'>): ApiKey {
	const scopes = attributes.array('scopes', (value, at) => {
		if (typeof value !== 'string') {
			throw new DataSourceError('invalid-response', `${at}: expected a string`);
		}
		return value;
	});
	return {
		id,
		name: attributes.string('name'),
		scopes,
		groups: attributes.has('groups') ? attributes.nonEmptyStrings('groups') : undefined,
		limitedTo: attributes.has('limitedTo') ? attributes.nonEmptyStrings('limitedTo') : undefined,
		createdAt: attributes.nonEmptyString('createdAt'),
		expiresAt: attributes.nonEmptyString('expiresAt'),
		kind: scopes.includes(SESSION_SCOPE) ? 'session' : 'key',
		current: attributes.optionalBoolean('current') ?? false
	};
}

/**
 * What is wrong with which field: the problem details point to it, e.g.
 * `/data/attributes/expiresAt` or `/data/attributes/scopes/0` for an entry of a list.
 */
function fieldErrors(body: unknown): Partial<Record<ApiKeyField, string>> {
	const errors = isRecord(body) && Array.isArray(body.errors) ? body.errors.filter(isRecord) : [];
	const fields: Partial<Record<ApiKeyField, string>> = {};
	for (const { source, detail } of errors) {
		const pointer = isRecord(source) && typeof source.pointer === 'string' ? source.pointer : '';
		const field = FIELDS.find((name) => new RegExp(`^/data/attributes/${name}(/|$)`).test(pointer));
		if (field && typeof detail === 'string' && !fields[field]) fields[field] = detail;
	}
	return fields;
}
