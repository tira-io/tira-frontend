import { describe, expect, it } from 'vitest';
import { comparisonPair, runActions, runStateText } from './run-actions.ts';

const run = { published: false, blinded: false, review: 'unreviewed' } as const;
const team = { reviewer: false, admin: false };
const organizer = { reviewer: true, admin: false };
const admin = { reviewer: true, admin: true };

describe('runActions', () => {
	it('lets the team evaluate and delete its run, but not publish, review or blind it', () => {
		expect(runActions(run, team)).toEqual({
			publish: false,
			evaluate: true,
			review: false,
			blind: false,
			delete: true,
			deleteBlocked: undefined
		});
	});

	it('lets only TIRA admins publish, also blinded runs', () => {
		expect(runActions({ ...run, published: true }, team).publish).toBe(false);
		expect(runActions(run, organizer).publish).toBe(false);
		expect(runActions(run, admin).publish).toBe(true);
		expect(runActions({ ...run, blinded: true }, admin).publish).toBe(true);
	});

	it('lets organizers review, and only admins blind', () => {
		expect(runActions(run, organizer)).toMatchObject({ review: true, blind: false });
		expect(runActions(run, admin)).toMatchObject({ review: true, blind: true });
	});

	it('refuses to delete published and valid runs, saying why', () => {
		const published = runActions({ ...run, published: true }, admin);
		expect(published.delete).toBe(false);
		expect(published.deleteBlocked).toMatch(/Unpublish/);
		for (const viewer of [team, organizer]) {
			expect(runActions({ ...run, published: true }, viewer).deleteBlocked).toMatch(
				/Ask the TIRA admins to unpublish/
			);
		}
		const valid = runActions({ ...run, review: 'valid' }, team);
		expect(valid.delete).toBe(false);
		expect(valid.deleteBlocked).toMatch(/valid/);
	});
});

describe('runStateText', () => {
	it('names review, visibility and hidden output', () => {
		expect(runStateText(run)).toBe('Not reviewed yet · Not published');
		expect(runStateText({ review: 'valid', published: true, blinded: true })).toBe(
			'Valid · Published · Output hidden'
		);
	});
});

describe('comparisonPair', () => {
	it('needs exactly two runs, kept in the order they were selected', () => {
		expect(comparisonPair(['b', 'a'])).toEqual(['b', 'a']);
		expect(comparisonPair(['a'])).toBeUndefined();
		expect(comparisonPair(['a', 'b', 'c'])).toBeUndefined();
	});
});
