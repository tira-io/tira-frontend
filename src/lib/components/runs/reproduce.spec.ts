import { describe, expect, it } from 'vitest';
import { commandLabel, metadataEntries } from './reproduce.ts';

describe('commandLabel', () => {
	it('names the known ways to reproduce a run, and shows others by ID', () => {
		expect(commandLabel('docker')).toBe('Run with Docker');
		expect(commandLabel('pyterrier')).toBe('pyterrier');
	});
});

describe('metadataEntries', () => {
	it('keeps text and shows nested values as JSON', () => {
		expect(metadataEntries({ tag: 'bm25', implementation: { source: 'pyterrier' }, k: 1 })).toEqual(
			[
				['tag', 'bm25'],
				['implementation', '{"source":"pyterrier"}'],
				['k', '1']
			]
		);
	});
});
