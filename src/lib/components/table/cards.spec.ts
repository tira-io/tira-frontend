import { describe, expect, it } from 'vitest';
import { cardLayout, cardRole, countParts } from './cards.ts';
import type { Column } from './types.ts';

type Row = { name: string };
const column = (id: string, extra: Partial<Column<Row>> = {}): Column<Row> => ({
	id,
	label: id,
	value: (row) => row.name,
	...extra
});

describe('cardRole', () => {
	it('derives the role from position and type', () => {
		expect(cardRole(column('name'), 0)).toBe('title');
		expect(cardRole(column('task'), 1)).toBe('line');
		expect(cardRole(column('host', { type: 'enum' }), 2)).toBe('badge');
		expect(cardRole(column('runs', { type: 'number' }), 3)).toBe('count');
	});

	it('lets a column choose its role', () => {
		expect(cardRole(column('downloads', { card: 'hidden' }), 4)).toBe('hidden');
		expect(cardRole(column('id', { card: 'title' }), 2)).toBe('title');
	});

	it('leaves out hidden columns, unless they have a role', () => {
		expect(cardRole(column('year', { type: 'number', hidden: true }), 1)).toBe('hidden');
		expect(cardRole(column('year', { hidden: true, card: 'line' }), 1)).toBe('line');
	});
});

describe('cardLayout', () => {
	it('groups the columns of a card', () => {
		const columns = [
			column('name'),
			column('submissions', { type: 'number' }),
			column('task'),
			column('host', { type: 'enum' }),
			column('downloads', { card: 'hidden' })
		];
		const layout = cardLayout(columns);

		expect(layout.title?.id).toBe('name');
		expect(layout.lines.map(({ id }) => id)).toEqual(['task']);
		expect(layout.meta.map(({ id }) => id)).toEqual(['submissions', 'host']);
		expect([...layout.counts].map(({ id }) => id)).toEqual(['submissions']);
	});
});

describe('countParts', () => {
	it('uses the label in lower case, singular for one', () => {
		expect(countParts('Datasets', 29)).toEqual({ number: '29', noun: 'datasets' });
		expect(countParts('Datasets', 1)).toEqual({ number: '1', noun: 'dataset' });
		expect(countParts('Submissions', 48563)).toEqual({ number: '48 563', noun: 'submissions' });
	});
});
