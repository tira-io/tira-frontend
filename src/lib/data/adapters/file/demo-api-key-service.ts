/**
 * `ApiKeyService` for the file data source: the keys live in memory, so a reload starts again with
 * the same few examples. Nothing leaves the browser. Meant for working on the UI without a backend.
 */
import {
	ApiKeyFieldError,
	LIMITED_TO_PATTERN,
	SESSION_SCOPE,
	type ApiKey,
	type ApiKeyService,
	type NewApiKey
} from '../../api-key-service.ts';

const DAY = 86_400_000;
const MAX_LIFETIME_DAYS = 366;

export function createDemoApiKeyService(
	ownGroups: readonly string[],
	now: () => Date = () => new Date()
): ApiKeyService {
	const at = (days: number) => new Date(now().getTime() + days * DAY).toISOString();
	let counter = 0;

	const tokens: ApiKey[] = [
		{
			id: 'demo-session-1',
			name: 'Login',
			scopes: [SESSION_SCOPE],
			createdAt: at(-1),
			expiresAt: at(29),
			kind: 'session',
			current: true
		},
		{
			id: 'demo-session-2',
			name: 'Login',
			scopes: [SESSION_SCOPE],
			createdAt: at(-12),
			expiresAt: at(18),
			kind: 'session',
			current: false
		},
		{
			id: 'demo-key-1',
			name: 'Laptop, tira-cli',
			scopes: ['tasks:read', 'datasets:read', 'users:read'],
			groups: [],
			createdAt: at(-20),
			expiresAt: at(70),
			kind: 'key',
			current: false
		},
		{
			id: 'demo-key-2',
			name: 'CI of our team',
			scopes: ['tasks:read', 'tasks:write'],
			groups: ownGroups.slice(0, 2),
			limitedTo: ['tasks/touche'],
			createdAt: at(-60),
			expiresAt: at(120),
			kind: 'key',
			current: false
		}
	];

	return {
		list: async () => structuredClone(tokens),

		async create(key: NewApiKey) {
			const fields = problemsOf(key, ownGroups, now());
			if (Object.keys(fields).length > 0) {
				throw new ApiKeyFieldError('POST /v1/tokens: HTTP 400 – invalid input', fields);
			}
			counter += 1;
			const created: ApiKey = {
				id: `demo-key-new-${counter}`,
				name: key.name,
				scopes: [...key.scopes],
				groups: [...(key.groups ?? [])],
				limitedTo: key.limitedTo && key.limitedTo.length > 0 ? [...key.limitedTo] : undefined,
				createdAt: now().toISOString(),
				expiresAt: key.expiresAt,
				kind: 'key',
				current: false
			};
			tokens.push(created);
			const secret = `tira_demo_${counter.toString().padStart(4, '0')}_not-a-real-key`;
			return { ...created, key: secret };
		},

		async revoke(id: string) {
			const index = tokens.findIndex((token) => token.id === id);
			if (index >= 0) tokens.splice(index, 1);
		}
	};
}

/** What the backend would refuse, by field. */
function problemsOf(key: NewApiKey, ownGroups: readonly string[], now: Date) {
	const fields: Partial<Record<keyof NewApiKey, string>> = {};
	const foreign = (key.groups ?? []).filter((group) => !ownGroups.includes(group));
	if (foreign.length > 0) fields.groups = `You do not belong to: ${foreign.join(', ')}.`;
	if ((key.limitedTo ?? []).some((entry) => !LIMITED_TO_PATTERN.test(entry))) {
		fields.limitedTo = 'Use entries like tasks/<id>.';
	}
	const expiresAt = Date.parse(key.expiresAt);
	if (!(expiresAt > now.getTime())) fields.expiresAt = 'The expiry must be in the future.';
	else if (expiresAt > now.getTime() + MAX_LIFETIME_DAYS * DAY) {
		fields.expiresAt = 'A key can be valid for one year at most.';
	}
	return fields;
}
