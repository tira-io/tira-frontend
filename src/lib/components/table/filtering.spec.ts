import { describe, expect, it } from 'vitest';
import {
	applyFilters,
	createFilter,
	describeFilter,
	distinctValues,
	normalize,
	parseDraft,
	parseFilter,
	resolveColumn,
	serializeFilter,
	sortRows,
	toFilter,
	toggleFilter
} from './filtering.ts';
import type { Column } from './types.ts';

type Task = { name: string; description: string; submissions: number; host: string };

const tasks: Task[] = [
	{ name: 'Author Diarization', description: 'Segment a document', submissions: 53, host: 'PAN' },
	{ name: 'Archive Query Log', description: 'Search the archive', submissions: 0, host: 'Webis' },
	{ name: 'Author Profiling', description: 'Infer author traits', submissions: 1066, host: 'PAN' },
	{ name: 'Image Retrieval', description: 'Find images', submissions: 7, host: 'Touché' }
];

const columns: Column<Task>[] = [
	{
		id: 'name',
		label: 'Task',
		value: (t) => t.name,
		searchText: (t) => `${t.name} ${t.description}`
	},
	{ id: 'submissions', label: 'Submissions', type: 'number', value: (t) => t.submissions },
	{ id: 'host', label: 'Host', type: 'enum', value: (t) => t.host }
];

const column = (id: string) => columns.find((c) => c.id === id)!;
const names = (rows: Task[]) => rows.map((t) => t.name);

function filtered(columnId: string | null, raw: string, exact = false) {
	const filter = createFilter(columnId ? column(columnId) : null, raw, { exact });
	return filter ? names(applyFilters(tasks, [filter], columns)) : null;
}

describe('normalize', () => {
	it('ignores case and diacritics', () => {
		expect(normalize('Touché')).toBe('touche');
	});
});

describe('createFilter', () => {
	it('returns null for blank input', () => {
		expect(createFilter(column('name'), '   ')).toBeNull();
	});

	it('identifies equal filters by the same id', () => {
		expect(createFilter(column('host'), 'PAN')?.id).toBe(createFilter(column('host'), 'PAN')?.id);
		expect(createFilter(column('host'), 'PAN')?.id).not.toBe(createFilter(null, 'PAN')?.id);
	});

	it('parses comparisons and ranges for number columns', () => {
		expect(createFilter(column('submissions'), '>=10')).toMatchObject({
			operator: 'gte',
			value: '10'
		});
		expect(createFilter(column('submissions'), '10 .. 50')).toMatchObject({
			operator: 'range',
			value: '10..50'
		});
		expect(createFilter(column('submissions'), '53')).toMatchObject({
			operator: 'equals',
			value: '53'
		});
	});

	it('falls back to a text search when a number column gets text', () => {
		expect(createFilter(column('submissions'), 'abc')).toMatchObject({ operator: 'contains' });
	});

	it('only matches whole values on enum columns when exact', () => {
		expect(createFilter(column('host'), 'PAN', { exact: true })?.operator).toBe('equals');
		expect(createFilter(column('host'), 'PAN')?.operator).toBe('contains');
		expect(createFilter(column('name'), 'x', { exact: true })?.operator).toBe('contains');
	});
});

describe('applyFilters', () => {
	it('searches all columns, including the extra search text', () => {
		expect(filtered(null, 'segment')).toEqual(['Author Diarization']);
	});

	it('requires every word, in any column', () => {
		expect(filtered(null, 'author pan')).toEqual(['Author Diarization', 'Author Profiling']);
		expect(filtered(null, 'author webis')).toEqual([]);
	});

	it('searches a single column only', () => {
		expect(filtered('name', 'pan')).toEqual([]);
		expect(filtered('host', 'pan')).toEqual(['Author Diarization', 'Author Profiling']);
	});

	it('ignores diacritics and case', () => {
		expect(filtered('host', 'TOUCHE')).toEqual(['Image Retrieval']);
	});

	it('compares numbers', () => {
		expect(filtered('submissions', '>50')).toEqual(['Author Diarization', 'Author Profiling']);
		expect(filtered('submissions', '<=7')).toEqual(['Archive Query Log', 'Image Retrieval']);
		expect(filtered('submissions', '5..60')).toEqual(['Author Diarization', 'Image Retrieval']);
		expect(filtered('submissions', '0')).toEqual(['Archive Query Log']);
		expect(filtered('submissions', '60..5')).toEqual(['Author Diarization', 'Image Retrieval']);
	});

	it('matches whole values for exact enum filters', () => {
		expect(filtered('host', 'Pa', true)).toEqual([]);
		expect(filtered('host', 'pan', true)).toEqual(['Author Diarization', 'Author Profiling']);
	});

	it('combines filters with AND', () => {
		const filters = [
			createFilter(column('host'), 'PAN')!,
			createFilter(column('name'), 'profiling')!
		];
		expect(names(applyFilters(tasks, filters, columns))).toEqual(['Author Profiling']);
	});

	it('returns every row without filters', () => {
		expect(applyFilters(tasks, [], columns)).toBe(tasks);
	});
});

describe('sortRows', () => {
	it('does not sort without a sort state and does not mutate', () => {
		expect(sortRows(tasks, columns, null)).toBe(tasks);
		sortRows(tasks, columns, { columnId: 'name', direction: 'asc' });
		expect(tasks[0].name).toBe('Author Diarization');
	});

	it('sorts numbers numerically', () => {
		const sorted = sortRows(tasks, columns, { columnId: 'submissions', direction: 'desc' });
		expect(sorted.map((t) => t.submissions)).toEqual([1066, 53, 7, 0]);
	});

	it('sorts text naturally and case-insensitively', () => {
		expect(names(sortRows(tasks, columns, { columnId: 'name', direction: 'asc' }))).toEqual([
			'Archive Query Log',
			'Author Diarization',
			'Author Profiling',
			'Image Retrieval'
		]);
	});

	it('keeps the original order for equal values', () => {
		expect(names(sortRows(tasks, columns, { columnId: 'host', direction: 'asc' }))).toEqual([
			'Author Diarization',
			'Author Profiling',
			'Image Retrieval',
			'Archive Query Log'
		]);
	});
});
describe('resolveColumn and parseDraft', () => {
	it('matches by id, label and unambiguous prefix', () => {
		expect(resolveColumn(columns, 'host')?.id).toBe('host');
		expect(resolveColumn(columns, 'TASK')?.id).toBe('name');
		expect(resolveColumn(columns, 'sub')?.id).toBe('submissions');
		expect(resolveColumn(columns, 'x')).toBeNull();
	});

	it('does not guess between ambiguous prefixes', () => {
		const ambiguous: Column<Task>[] = [
			{ id: 'a', label: 'Score', value: () => 0 },
			{ id: 'b', label: 'Scope', value: () => 0 }
		];
		expect(resolveColumn(ambiguous, 'sco')).toBeNull();
	});

	it('splits column:value drafts', () => {
		expect(parseDraft('host: PAN', columns)).toMatchObject({ value: 'PAN' });
		expect(parseDraft('host:', columns)?.column.id).toBe('host');
		expect(parseDraft('unknown:x', columns)).toBeNull();
		expect(parseDraft('no separator', columns)).toBeNull();
	});
});

describe('describeFilter', () => {
	it('describes filters for the pills', () => {
		expect(describeFilter(createFilter(column('submissions'), '>=10')!, columns)).toEqual({
			column: 'Submissions',
			text: '≥ 10'
		});
		expect(describeFilter(createFilter(column('submissions'), '10..50')!, columns).text).toBe(
			'10-50'
		);
		expect(describeFilter(createFilter(column('host'), 'PAN', { exact: true })!, columns)).toEqual({
			column: 'Host',
			text: 'PAN'
		});
		expect(describeFilter(createFilter(null, 'diarization')!, columns)).toEqual({
			column: null,
			text: 'diarization'
		});
	});
});

describe('distinctValues', () => {
	it('lists each value once, sorted', () => {
		expect(distinctValues(tasks, column('host'))).toEqual(['PAN', 'Touché', 'Webis']);
		expect(distinctValues(tasks, column('host'), 2)).toEqual(['PAN', 'Touché']);
	});
});

describe('filters in the URL', () => {
	it('reads back what it wrote, for a column and for everywhere', () => {
		for (const filter of [
			createFilter(columns[0], 'diar: 1')!,
			createFilter(null, 'author dia')!,
			createFilter(columns[2], '10..50')!
		]) {
			expect(parseFilter(serializeFilter(filter), columns)).toEqual(filter);
		}
	});

	it('keeps colons in the value', () => {
		const filter = createFilter(null, 'a:b:c')!;
		expect(parseFilter(serializeFilter(filter), columns)?.value).toBe('a:b:c');
	});

	it('reads columns whose ID has a colon, e.g. the measures of a leaderboard', () => {
		const measure: Column<Task> = {
			id: 'measure:micro-f',
			label: 'micro-f',
			type: 'number',
			value: (t) => t.submissions
		};
		const filter = createFilter(measure, '>0.2')!;
		expect(parseFilter(serializeFilter(filter), [...columns, measure])).toEqual(filter);
	});

	it('ignores text that is no filter of the table', () => {
		expect(parseFilter('nonsense', columns)).toBeNull();
		expect(parseFilter('unknown:contains:x', columns)).toBeNull();
		expect(parseFilter(`${columns[0].id}:bogus:x`, columns)).toBeNull();
		expect(parseFilter(`${columns[0].id}:contains:  `, columns)).toBeNull();
	});
});

describe('exact filters of one column', () => {
	const host = (value: string) => toFilter('host', 'equals', value);

	it('are alternatives', () => {
		expect(names(applyFilters(tasks, [host('PAN'), host('Webis')], columns))).toEqual([
			'Author Diarization',
			'Archive Query Log',
			'Author Profiling'
		]);
	});

	it('must match together with the filters of other columns', () => {
		const filters = [host('PAN'), host('Webis'), toFilter('submissions', 'gt', '50')];
		expect(names(applyFilters(tasks, filters, columns))).toEqual([
			'Author Diarization',
			'Author Profiling'
		]);
	});
});

describe('columns with several values', () => {
	type Paper = { title: string; year: number; events: string[] };
	const papers: Paper[] = [
		{ title: 'A', year: 2024, events: ['PAN 2024', 'PAN 2025'] },
		{ title: 'B', year: 2026, events: ['PAN 2025'] },
		{ title: 'C', year: 2025, events: [] }
	];
	const paperColumns: Column<Paper>[] = [
		{ id: 'title', label: 'Title', value: (p) => p.title, sortValue: (p) => p.year },
		{
			id: 'event',
			label: 'Event',
			type: 'enum',
			value: (p) => p.events.join(', '),
			values: (p) => p.events
		}
	];
	const titles = (rows: Paper[]) => rows.map(({ title }) => title);

	it('match an exact filter with any of them', () => {
		const exact = (value: string) =>
			titles(applyFilters(papers, [toFilter('event', 'equals', value)], paperColumns));
		expect(exact('PAN 2025')).toEqual(['A', 'B']);
		expect(exact('PAN 2024')).toEqual(['A']);
		expect(exact('PAN')).toEqual([]);
	});

	it('suggest each value once', () => {
		expect(distinctValues(papers, paperColumns[1])).toEqual(['PAN 2024', 'PAN 2025']);
	});

	it('sort by the sort value of a column', () => {
		const sorted = sortRows(papers, paperColumns, { columnId: 'title', direction: 'desc' });
		expect(titles(sorted)).toEqual(['B', 'C', 'A']);
	});
});

it('toggleFilter adds a filter and removes it again', () => {
	const pan = toFilter('host', 'equals', 'PAN');
	const webis = toFilter('host', 'equals', 'Webis');

	expect(toggleFilter([pan], webis)).toEqual([pan, webis]);
	expect(toggleFilter([pan, webis], toFilter('host', 'equals', 'PAN'))).toEqual([webis]);
});
