import { describe, expect, it } from 'vitest';
import { addItems, canonicalItem, matchingSuggestions, splitItems } from './list-items.ts';

describe('splitItems', () => {
	it('splits a pasted list on lines, spaces, commas and semicolons', () => {
		expect(splitItems('team-a\nteam-b, team-c;team-d\tteam-e  ')).toEqual([
			'team-a',
			'team-b',
			'team-c',
			'team-d',
			'team-e'
		]);
	});

	it('is empty for blank text', () => {
		expect(splitItems(' ,\n ')).toEqual([]);
	});
});

describe('addItems', () => {
	it('appends new items once, in order', () => {
		expect(addItems(['a'], ['b', 'a', ' c ', '', 'b'])).toEqual(['a', 'b', 'c']);
	});
});

describe('canonicalItem', () => {
	const suggestions = [{ value: 'nDCG@10' }, { value: 'RR' }];

	it('takes the spelling of a suggestion that matches regardless of case', () => {
		expect(canonicalItem(' ndcg@10 ', suggestions)).toBe('nDCG@10');
	});

	it('keeps an item without a matching suggestion as typed', () => {
		expect(canonicalItem('P@5', suggestions)).toBe('P@5');
	});
});

describe('matchingSuggestions', () => {
	const formats = [
		{ value: 'run.txt', detail: 'TREC run file' },
		{ value: '*.jsonl', detail: 'Any JSON Lines file' },
		{ value: 'trec-rag-runs', detail: 'TREC RAG responses' },
		{ value: 'qrels.txt', detail: 'Relevance judgments' }
	];

	it('offers everything not chosen yet for an empty query', () => {
		expect(matchingSuggestions(formats, ['run.txt'], '').map((s) => s.value)).toEqual([
			'*.jsonl',
			'trec-rag-runs',
			'qrels.txt'
		]);
	});

	it('ranks values starting with the query before values and explanations containing it', () => {
		expect(matchingSuggestions(formats, [], 'r').map((s) => s.value)).toEqual([
			'run.txt',
			'trec-rag-runs',
			'qrels.txt'
		]);
		expect(matchingSuggestions(formats, [], 'judgments').map((s) => s.value)).toEqual([
			'qrels.txt'
		]);
	});

	it('ignores case and stops at the limit', () => {
		expect(matchingSuggestions(formats, [], 'TREC', 1).map((s) => s.value)).toEqual([
			'trec-rag-runs'
		]);
	});
});
