/**
 * What the form for a new API key checks and sends. The backend checks everything again; this
 * only tells users what is wrong before they send it.
 */
import { type ApiKeyField, type ApiKeyScope, type NewApiKey } from '#lib/data/api-key-service.ts';

/** How long a key may be valid, in days. The backend allows at most 366, and the clocks may differ. */
export const EXPIRY_DAYS = [30, 90, 180, 365] as const;
export const DEFAULT_EXPIRY_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NAME_LENGTH = 100;

export interface ApiKeyDraft {
	name: string;
	scopes: readonly ApiKeyScope[];
	/** The groups of the owner that the key may use. None unless the user ticks them. */
	groups: readonly string[];
	days: number;
}

export const emptyDraft = (): ApiKeyDraft => ({
	name: '',
	scopes: [],
	groups: [],
	days: DEFAULT_EXPIRY_DAYS
});

export function validateDraft(draft: ApiKeyDraft): Partial<Record<ApiKeyField, string>> {
	const errors: Partial<Record<ApiKeyField, string>> = {};
	const name = draft.name.trim();
	if (!name) errors.name = 'Please give the key a name';
	else if (name.length > MAX_NAME_LENGTH) {
		errors.name = `Use at most ${MAX_NAME_LENGTH} characters.`;
	}
	if (draft.scopes.length === 0) errors.scopes = 'Choose at least one thing the key may do.';
	return errors;
}

/** The request for a valid draft. Not used for an invalid one: check it with `validateDraft` first. */
export function toNewApiKey(draft: ApiKeyDraft, now: Date): NewApiKey {
	return {
		name: draft.name.trim(),
		scopes: draft.scopes,
		groups: draft.groups,
		expiresAt: new Date(now.getTime() + draft.days * DAY_MS).toISOString()
	};
}

const PREFIXES = [
	['tira_org_', 'Organization'],
	['tira_vm_', 'Team']
] as const;

/** What a user calls a group, e.g. `tira_vm_team-a` is the team `team-a`. Unknown groups keep their name. */
export function describeGroup(group: string): string {
	for (const [prefix, kind] of PREFIXES) {
		if (group.startsWith(prefix) && group.length > prefix.length) {
			return `${kind} ${group.slice(prefix.length)}`;
		}
	}
	if (group === 'admins' || group === 'tira_reviewer') return `Administrator (${group})`;
	return group;
}

/** Whether a key may get the group: the backend accepts only teams, organizations and `tira_reviewer`. */
export function isKeyGroup(group: string): boolean {
	return group === 'tira_reviewer' || PREFIXES.some(([prefix]) => group.startsWith(prefix));
}
