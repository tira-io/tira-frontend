import { describe, expect, it } from 'vitest';
import { DataSourceError } from '#lib/data/errors.ts';
import {
	claimIdFromHash,
	claimTarget,
	describeClaimFailure,
	normalizeClaimId,
	validateNewGroup,
	PENDING_CLAIM_KEY,
	rememberClaimId,
	takeRememberedClaimId
} from './claim.ts';

const UUID = '00000000-0000-4000-8000-000000000001';

describe('claimIdFromHash', () => {
	it('reads the ID from the hash', () => {
		expect(claimIdFromHash(`#${UUID}`)).toBe(UUID);
		expect(claimIdFromHash(UUID)).toBe(UUID);
	});

	it('has none for an empty or malformed hash', () => {
		expect(claimIdFromHash('')).toBeUndefined();
		expect(claimIdFromHash('#')).toBeUndefined();
		expect(claimIdFromHash('#<script>')).toBeUndefined();
		expect(claimIdFromHash('#%E0%A4%A')).toBeUndefined();
	});
});

describe('normalizeClaimId', () => {
	it('trims a pasted ID', () => {
		expect(normalizeClaimId(`  ${UUID}\n`)).toBe(UUID);
	});

	it('takes the ID out of a pasted link of the old frontend or of this page', () => {
		expect(normalizeClaimId(`https://www.tira.io/claim-submission/${UUID}`)).toBe(UUID);
		expect(normalizeClaimId(`https://tira.example/claim#${UUID}`)).toBe(UUID);
	});

	it('refuses text that cannot be an ID', () => {
		expect(normalizeClaimId('short')).toBeUndefined();
		expect(normalizeClaimId('two words here')).toBeUndefined();
		expect(normalizeClaimId('../../etc/passwd')).toBeUndefined();
	});
});

describe('validateNewGroup', () => {
	const valid = { name: 'BM25', description: 'Plain BM25 with default parameters.', paperUrl: '' };

	it('accepts a name and a description', () => {
		expect(validateNewGroup(valid)).toEqual({});
		expect(validateNewGroup({ ...valid, paperUrl: 'https://doi.org/10.1/x' })).toEqual({});
	});

	it('requires a name and a description like the old form', () => {
		expect(validateNewGroup({ name: ' ', description: '', paperUrl: '' })).toEqual({
			name: 'Enter a name for your approach.',
			description: 'Describe the approach that produced the run.'
		});
	});

	it('limits their length and checks the paper link', () => {
		expect(validateNewGroup({ ...valid, name: 'x'.repeat(31) }).name).toMatch(/at most 30/);
		expect(validateNewGroup({ ...valid, description: 'x'.repeat(501) }).description).toMatch(
			/at most 500/
		);
		expect(validateNewGroup({ ...valid, paperUrl: 'javascript:alert(1)' }).paperUrl).toMatch(
			/https/
		);
	});
});

describe('claimTarget', () => {
	const answers = { name: ' BM25 ', description: ' Baseline ', paperUrl: '' };

	it('claims into the chosen group, or a new one with the trimmed answers', () => {
		expect(claimTarget('existing-group', 'g1', answers)).toEqual({
			kind: 'existing-group',
			groupId: 'g1'
		});
		expect(claimTarget('new-group', 'g1', answers)).toEqual({
			kind: 'new-group',
			name: 'BM25',
			description: 'Baseline',
			paperUrl: ''
		});
	});
});

describe('describeClaimFailure', () => {
	it('keeps the backend’s message', () => {
		expect(describeClaimFailure(new DataSourceError('server', 'Upload group x not found'))).toBe(
			'TIRA did not claim the upload. Upload group x not found'
		);
	});

	it('explains a refusal', () => {
		expect(describeClaimFailure(new DataSourceError('forbidden', 'x'))).toMatch(/member/);
	});
});

describe('rememberClaimId', () => {
	function memoryStorage() {
		const items = new Map<string, string>();
		return {
			getItem: (key: string) => items.get(key) ?? null,
			setItem: (key: string, value: string) => void items.set(key, value),
			removeItem: (key: string) => void items.delete(key),
			items
		};
	}

	it('gives the ID back once, after signing in', () => {
		const storage = memoryStorage();
		rememberClaimId('00000000-0000-4000-8000-000000000001', storage);

		expect(storage.items.get(PENDING_CLAIM_KEY)).toBe('00000000-0000-4000-8000-000000000001');
		expect(takeRememberedClaimId(storage)).toBe('00000000-0000-4000-8000-000000000001');
		expect(takeRememberedClaimId(storage)).toBeUndefined();
	});

	it('ignores what cannot be an ID and blocked storage', () => {
		const storage = memoryStorage();
		storage.setItem(PENDING_CLAIM_KEY, 'not an id!');
		expect(takeRememberedClaimId(storage)).toBeUndefined();

		const blocked = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			},
			removeItem: () => {}
		};
		expect(() => rememberClaimId('00000000-0000-4000-8000-000000000001', blocked)).not.toThrow();
		expect(takeRememberedClaimId(blocked)).toBeUndefined();
	});
});
