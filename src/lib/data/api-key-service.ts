/**
 * The API keys of the signed-in user, and their sessions: both are tokens of the v1 API
 * (https://docs.tira.io/development/specification/restapi/index.html, "API Keys").
 *
 * A key is for programs, e.g. the TIRA client. It has the scopes the user chose, belongs only to the
 * groups they chose, and expires. The backend shows the secret `key` only when it creates it.
 */
import { DataSourceError } from './errors.ts';

/** What an API key can be allowed to do. The backend rejects every other scope (`SCOPES` in `tokens.py`). */
export const API_KEY_SCOPES = [
	{ id: 'datasets:read', label: 'Read datasets' },
	{ id: 'datasets:write', label: 'Change datasets' },
	{ id: 'jobs:write', label: 'Report on running jobs' },
	{ id: 'organizations:read', label: 'Read organizations' },
	{ id: 'organizations:write', label: 'Change organizations' },
	{ id: 'reviews:read', label: 'Read reviews' },
	{ id: 'reviews:write', label: 'Write reviews' },
	{ id: 'runs:read', label: 'Read runs' },
	{ id: 'runs:write', label: 'Change runs' },
	{ id: 'software:read', label: 'Read software' },
	{ id: 'software:run', label: 'Run software' },
	{ id: 'software:write', label: 'Change software' },
	{ id: 'tasks:read', label: 'Read tasks' },
	{ id: 'tasks:write', label: 'Change tasks' },
	{ id: 'users:read', label: 'Read your account' }
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number]['id'];

/** The scope of a login: it may do whatever its user may. Keys never have it. */
export const SESSION_SCOPE = '*';

/** What `limitedTo` accepts, e.g. `tasks/touche` (the backend checks it too). */
export const LIMITED_TO_PATTERN = /^(organizations|tasks|datasets)\/[^/]+$/;

export interface ApiKey {
	readonly id: string;
	readonly name: string;
	readonly scopes: readonly string[];
	/**
	 * The groups of the owner that the key may use, e.g. `tira_org_webis`. Absent for a session,
	 * which may use all of them.
	 */
	readonly groups?: readonly string[];
	/** The organizations, tasks and datasets the key works for, e.g. `tasks/touche`; absent for all. */
	readonly limitedTo?: readonly string[];
	/** ISO 8601 */
	readonly createdAt: string;
	/** ISO 8601 */
	readonly expiresAt: string;
	/** A key is for programs; a session is a login in a browser. */
	readonly kind: 'key' | 'session';
	/** Whether this is the token that the request came with, i.e. the session in use. */
	readonly current: boolean;
}

export interface NewApiKey {
	readonly name: string;
	readonly scopes: readonly ApiKeyScope[];
	readonly groups?: readonly string[];
	readonly limitedTo?: readonly string[];
	/** ISO 8601, in the future and at most a year from now. */
	readonly expiresAt: string;
}

export interface CreatedApiKey extends ApiKey {
	/** The secret. Only the response to the creation has it. */
	readonly key: string;
}

export type ApiKeyField = keyof NewApiKey;

/** The backend refused the key because of its input: what is wrong, by field. */
export class ApiKeyFieldError extends DataSourceError {
	readonly fields: Readonly<Partial<Record<ApiKeyField, string>>>;

	constructor(message: string, fields: Readonly<Partial<Record<ApiKeyField, string>>>) {
		super('unexpected-status', message, { status: 400 });
		this.fields = fields;
	}
}

/** Rejects with a `DataSourceError` on failure, like the other services. */
export interface ApiKeyService {
	/** The keys and sessions of the user that are still valid. */
	list(): Promise<ApiKey[]>;
	/** Rejects with an `ApiKeyFieldError` if an input is invalid. */
	create(key: NewApiKey): Promise<CreatedApiKey>;
	/** Makes a key unusable or ends a session. A key that is gone already counts as revoked. */
	revoke(id: string): Promise<void>;
}
