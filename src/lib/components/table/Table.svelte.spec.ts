import type { ResolvedPathname } from '$app/types';
import { createRawSnippet } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Table from './Table.svelte';
import { createFilter } from './filtering.ts';
import type { Column } from './types.ts';

// The tests render the table without an app around it, so the router is replaced.
const { router } = vi.hoisted(() => ({
	router: { goto: vi.fn(), page: { url: new URL('http://localhost/tasks'), state: {} } }
}));
vi.mock('$app/navigation', () => ({ goto: router.goto }));
vi.mock('$app/state', () => ({ page: router.page }));

type Row = { id: number; name: string; host: string; submissions: number };

const rows: Row[] = Array.from({ length: 120 }, (_, index) => ({
	id: index,
	name: `Task ${index + 1}`,
	host: index % 2 === 0 ? 'PAN' : 'Webis',
	submissions: index
}));

const columns: Column<Row>[] = [
	{ id: 'name', label: 'Task', value: (row) => row.name },
	{ id: 'host', label: 'Host', type: 'enum', value: (row) => row.host },
	{ id: 'submissions', label: 'Submissions', type: 'number', value: (row) => row.submissions }
];

// `render` resolves once the component is mounted (vitest-browser-svelte 3), so always await it.
async function renderTable(props: Record<string, unknown> = {}) {
	const { container } = await render(Table<Row>, {
		columns,
		rows,
		rowKey: (row: Row) => row.id,
		label: 'Tasks',
		...props
	});
	const bodyRows = () => container.querySelectorAll('tbody tr').length;
	const search = page.getByRole('combobox', { name: 'Filter Tasks' });
	return { container, bodyRows, search };
}

beforeEach(() => {
	router.goto.mockReset();
	router.page.url = new URL('http://localhost/tasks');
});

describe('Table.svelte', () => {
	it('shows all rows without pagination', async () => {
		const { bodyRows } = await renderTable();

		await expect.poll(bodyRows).toBe(120);
		await expect.element(page.getByRole('status')).toMatchTextContent('120 rows');
		await expect.element(page.getByText('Rows per page')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
	});

	it('splits the rows into pages', async () => {
		const { container, bodyRows } = await renderTable({ pageSize: 50 });
		const firstRow = () => container.querySelector('tbody tr')?.textContent;
		const previous = page.getByRole('button', { name: 'Previous' });
		const next = page.getByRole('button', { name: 'Next' });

		await expect.element(page.getByText('1–50 of 120')).toBeVisible();
		await expect.element(previous).toBeDisabled();
		expect(bodyRows()).toBe(50);

		await next.click();
		await next.click();
		await expect.element(page.getByText('101–120 of 120')).toBeVisible();
		await expect.element(next).toBeDisabled();
		expect(bodyRows()).toBe(20);
		expect(firstRow()).toContain('Task 101');

		// The order changes all pages, so it starts with the first one again.
		await page.getByRole('button', { name: 'Submissions' }).click();
		await expect.element(page.getByText('1–50 of 120')).toBeVisible();
	});

	it('needs no pages for a few rows', async () => {
		await renderTable({ rows: rows.slice(0, 50), pageSize: 50 });

		await expect.element(page.getByRole('table')).toBeVisible();
		expect(page.getByRole('button', { name: 'Next' }).query()).toBeNull();
	});

	it('shows the first rows until asked for all', async () => {
		const { bodyRows } = await renderTable({ limit: 10 });

		await expect.element(page.getByText('Showing 10 of 120 tasks')).toBeVisible();
		expect(bodyRows()).toBe(10);
		await page.getByRole('button', { name: 'Show all' }).click();
		await expect.poll(bodyRows).toBe(120);
	});

	it('links to the page that has all rows', async () => {
		const { bodyRows } = await renderTable({
			limit: 10,
			more: { label: 'All in the catalog', href: '/catalog' as ResolvedPathname }
		});

		await expect
			.element(page.getByRole('link', { name: 'All in the catalog' }))
			.toHaveAttribute('href', '/catalog');
		expect(bodyRows()).toBe(10);
	});

	it('filters by a hidden column without showing it', async () => {
		const { bodyRows } = await renderTable({
			columns: [columns[0], { ...columns[2], hidden: true }],
			filters: [createFilter(columns[2], '>=110')]
		});

		await expect.poll(bodyRows).toBe(10);
		expect(page.getByRole('columnheader').elements()).toHaveLength(1);
	});

	it('can do without the search', async () => {
		const { search } = await renderTable({ searchable: false });

		await expect.element(page.getByRole('table')).toBeVisible();
		expect(search.query()).toBeNull();
	});

	it('shows the text of a column but sorts by its value', async () => {
		const { container } = await renderTable({
			rows: rows.slice(0, 3),
			columns: [
				columns[0],
				{
					id: 'submissions',
					label: 'Submissions',
					type: 'number',
					value: (row: Row) => row.submissions,
					text: (row: Row) => ['none', 'one', 'two'][row.submissions] ?? ''
				}
			],
			sort: { columnId: 'submissions', direction: 'desc' }
		});

		const cells = () =>
			[...container.querySelectorAll('tbody tr td:last-child')].map((td) => td.textContent?.trim());
		await expect.poll(cells).toEqual(['two', 'one', 'none']);
	});

	it('searches all columns and shows the filter as a pill', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'Task 50 Webis');
		await userEvent.keyboard('{Enter}');

		// Every word has to match, but each one may be in a different column.
		// "Task 51" has 50 submissions but is a PAN task, so only "Task 50" is left.
		await expect.poll(bodyRows).toBe(1);
		await expect.element(page.getByRole('status')).toMatchTextContent('1 of 120 rows');
		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.toMatchTextContent('Task 50 Webis');
	});

	it('filters a single column by a value picked from the suggestions', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'host:');
		await userEvent.click(page.getByRole('option', { name: /^Webis/ }));

		await expect.poll(bodyRows).toBe(60);
		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.toMatchTextContent('Host: Webis');
	});

	it('keeps the suggestions out once shown, until Escape or the arrow button puts them away', async () => {
		const { search } = await renderTable();
		const suggestions = page.getByRole('listbox', { name: 'Suggestions' });

		await userEvent.click(search);
		await expect.element(suggestions).toBeVisible();

		await userEvent.type(search, 'task');
		await userEvent.keyboard('{Enter}');
		await userEvent.click(page.getByRole('status'));
		await expect.element(suggestions).toBeVisible();

		await userEvent.click(page.getByRole('button', { name: 'Hide suggestions' }));
		await expect.element(suggestions).not.toBeInTheDocument();

		await userEvent.click(page.getByRole('button', { name: 'Show suggestions' }));
		await expect.element(suggestions).toBeVisible();
		await userEvent.click(search);
		await userEvent.keyboard('{Escape}');
		await expect.element(suggestions).not.toBeInTheDocument();
	});

	it('understands number comparisons and ranges', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'submissions:>=100');
		await userEvent.keyboard('{Enter}');
		await expect.poll(bodyRows).toBe(20);

		await userEvent.type(search, 'submissions:100..104');
		await userEvent.keyboard('{Enter}');
		await expect.poll(bodyRows).toBe(5);
	});

	it('removes the last filter with Backspace and a filter with its button', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'submissions:>=100');
		await userEvent.keyboard('{Enter}');
		await userEvent.type(search, 'task');
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('listitem').filter({ hasText: 'task' })).toBeVisible();

		await userEvent.keyboard('{Backspace}');
		await expect
			.element(page.getByRole('button', { name: 'Remove filter task' }))
			.not.toBeInTheDocument();
		await expect.poll(bodyRows).toBe(20);

		await userEvent.click(page.getByRole('button', { name: 'Remove filter Submissions: ≥ 100' }));
		await expect.poll(bodyRows).toBe(120);
	});

	it('sorts a column and tells assistive technology', async () => {
		const { container } = await renderTable();
		const header = page.getByRole('columnheader', { name: 'Submissions' });
		const firstCell = () => container.querySelector('tbody tr td')?.textContent?.trim();

		await expect.element(header).not.toHaveAttribute('aria-sort');

		await userEvent.click(page.getByRole('button', { name: 'Submissions' }));
		await expect.element(header).toHaveAttribute('aria-sort', 'descending');
		await expect.poll(firstCell).toBe('Task 120');

		await userEvent.click(page.getByRole('button', { name: 'Submissions' }));
		await expect.element(header).toHaveAttribute('aria-sort', 'ascending');
		await expect.poll(firstCell).toBe('Task 1');

		await userEvent.click(page.getByRole('button', { name: 'Submissions' }));
		await expect.element(header).not.toHaveAttribute('aria-sort');
	});

	it('explains an empty result and offers to clear the filters', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'nothing matches this');
		await userEvent.keyboard('{Enter}');

		await expect
			.element(page.getByRole('table').getByText('No rows match.', { exact: false }))
			.toBeVisible();

		await userEvent.click(page.getByRole('button', { name: 'Clear all filters' }).first());
		await expect.poll(bodyRows).toBe(120);
	});
});

describe('Table.svelte live search', () => {
	afterEach(() => vi.useRealTimers());

	it('filters while typing, after a pause since the last keystroke', async () => {
		const { bodyRows, search } = await renderTable();
		await expect.poll(bodyRows).toBe(120);

		await userEvent.type(search, 'Task 50 Webis');
		// Debounced: right after typing nothing has changed yet ...
		expect(bodyRows()).toBe(120);
		// ... and shortly after, without pressing Enter, the rows are filtered.
		await expect.poll(bodyRows, { timeout: 2000 }).toBe(1);
		await expect.element(page.getByRole('status')).toMatchTextContent('1 of 120 rows');
		// It is no pill yet: the text is still being typed.
		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.not.toBeInTheDocument();
	});

	it('filters one column when typing `column:value`', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'Host: PAN');

		await expect.poll(bodyRows, { timeout: 2000 }).toBe(60);
	});

	it('shows all rows again right away when the input is cleared', async () => {
		const { bodyRows, search } = await renderTable();
		await userEvent.type(search, 'Task 50 Webis');
		await expect.poll(bodyRows, { timeout: 2000 }).toBe(1);

		await userEvent.clear(search);

		expect(bodyRows()).toBe(120);
	});

	it('keeps the rows filtered when Enter turns the text into a pill', async () => {
		const { bodyRows, search } = await renderTable();

		await userEvent.type(search, 'Task 50 Webis');
		await userEvent.keyboard('{Enter}');

		await expect.poll(bodyRows).toBe(1);
		await expect.element(page.getByRole('list', { name: 'Active filters' })).toBeInTheDocument();
	});
});

describe('Table.svelte links', () => {
	const linked: Column<Row>[] = [
		{
			id: 'name',
			label: 'Task',
			value: (row) => row.name,
			href: (row) => `/tasks/${row.id}` as ResolvedPathname
		},
		{ id: 'host', label: 'Host', type: 'enum', value: (row) => row.host }
	];

	it('links the cells of a column that has an href', async () => {
		await renderTable({ columns: linked });

		await expect
			.element(page.getByRole('link', { name: 'Task 1', exact: true }))
			.toHaveAttribute('href', '/tasks/0');
		await expect.element(page.getByRole('link', { name: 'PAN' })).not.toBeInTheDocument();
	});

	it('does not link a cell whose href is undefined', async () => {
		await renderTable({
			columns: [{ ...linked[0], href: (row: Row) => (row.id === 0 ? undefined : '/x') }]
		});

		await expect
			.element(page.getByRole('link', { name: 'Task 1', exact: true }))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: 'Task 2', exact: true })).toBeVisible();
	});
});

describe('Table.svelte action', () => {
	it('shows no action button by default', async () => {
		await renderTable();

		await expect.element(page.getByRole('button', { name: 'New task' })).not.toBeInTheDocument();
	});

	it('runs the action when the button is clicked', async () => {
		const onclick = vi.fn();
		await renderTable({ action: { label: 'New task', onclick } });

		await userEvent.click(page.getByRole('button', { name: 'New task' }));

		expect(onclick).toHaveBeenCalledOnce();
	});

	it('turns the action into a link when it has an href', async () => {
		await renderTable({ action: { label: 'New task', href: '/tasks/new' as ResolvedPathname } });

		await expect
			.element(page.getByRole('link', { name: 'New task' }))
			.toHaveAttribute('href', '/tasks/new');
		await expect.element(page.getByRole('button', { name: 'New task' })).not.toBeInTheDocument();
	});
});

describe('Table.svelte loading', () => {
	it('shows placeholder rows in the real columns and announces the loading state', async () => {
		const { container } = await renderTable({ rows: [], loading: true, placeholderRows: 5 });

		expect(container.querySelectorAll('tbody tr.placeholder')).toHaveLength(5);
		expect(container.querySelectorAll('tbody tr.placeholder td')).toHaveLength(5 * columns.length);
		await expect.element(page.getByRole('columnheader', { name: 'Submissions' })).toBeVisible();
		await expect.element(page.getByRole('status')).toMatchTextContent('Loading tasks…');
		await expect.element(page.getByRole('table')).toHaveAttribute('aria-busy', 'true');
		await expect
			.element(page.getByText('No rows match.', { exact: false }))
			.not.toBeInTheDocument();
	});

	it('hides the placeholders from assistive technology', async () => {
		const { container } = await renderTable({ rows: [], loading: true });

		for (const row of container.querySelectorAll('tbody tr')) {
			expect(row.getAttribute('aria-hidden')).toBe('true');
		}
	});

	it('accepts filters while loading', async () => {
		const { search } = await renderTable({ rows: [], loading: true });

		await userEvent.type(search, 'host:Webis');
		await userEvent.keyboard('{Enter}');

		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.toMatchTextContent('Host: Webis');
	});

	// Pages own the filters (`bind:filters`), so filters typed while loading reach the loaded table.
	it('applies existing filters when the rows arrive', async () => {
		const host = columns.find((column) => column.id === 'host') ?? null;
		const screen = await render(Table<Row>, {
			columns,
			rows: [] as Row[],
			rowKey: (row: Row) => row.id,
			label: 'Tasks',
			loading: true,
			filters: [createFilter(host, 'Webis', { exact: true })].filter((filter) => filter !== null)
		});

		await screen.rerender({ rows, loading: false });

		await expect
			.poll(() => screen.container.querySelectorAll('tbody tr:not(.placeholder)').length)
			.toBe(60);
		await expect.element(page.getByRole('status')).toMatchTextContent('60 of 120 rows');
		await expect.element(page.getByRole('table')).toHaveAttribute('aria-busy', 'false');
	});
});

describe('Table.svelte details', () => {
	const details = createRawSnippet<[{ row: Row }]>((getContext) => ({
		render: () => `<p class="row-details">Details about ${getContext().row.name}</p>`
	}));

	it('expands and collapses a row with its button', async () => {
		await renderTable({ details });
		const toggle = page.getByRole('button', { name: 'Details of Task 1', exact: true }).first();

		await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
		await userEvent.click(toggle);
		await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect
			.element(page.getByText('Details about Task 1', { exact: true }).first())
			.toBeVisible();

		const controls = toggle.element().getAttribute('aria-controls');
		expect(controls && document.getElementById(controls)?.textContent).toContain('Task 1');

		await userEvent.click(toggle);
		await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect
			.element(page.getByText('Details about Task 1', { exact: true }).first())
			.not.toBeInTheDocument();
	});
});

describe('Table.svelte on a phone', () => {
	beforeEach(async () => {
		await page.viewport(375, 812);
	});
	afterEach(async () => {
		await page.viewport(1280, 800);
	});

	it('shows each row as a card built from the columns', async () => {
		const { container } = await renderTable({
			columns: [
				{ ...columns[0], href: (row: Row) => `/tasks/${row.id}` as ResolvedPathname },
				...columns.slice(1)
			]
		});

		const cards = page.getByRole('list', { name: 'Tasks' }).getByRole('listitem');
		await expect.poll(() => cards.elements().length).toBe(120);
		// Only the layout in use is rendered.
		expect(container.querySelector('table')).toBeNull();

		const second = container.querySelectorAll('.cards .card')[1];
		expect(second.querySelector('.card-title')?.textContent?.trim()).toBe('Task 2');
		expect(second.querySelector('.badge')?.textContent?.trim()).toBe('Webis');
		expect(second.querySelector('.count')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'1 submission'
		);
		expect(container.querySelectorAll('.cards .count.zero')).toHaveLength(1);
	});

	it('opens the details inside the card', async () => {
		const details = createRawSnippet<[{ row: Row }]>((getContext) => ({
			render: () => `<p>Details about ${getContext().row.name}</p>`
		}));
		await renderTable({ details });

		const toggle = page
			.getByRole('list', { name: 'Tasks' })
			.getByRole('button', { name: 'Details of Task 3', exact: true });
		await userEvent.click(toggle);

		await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect
			.element(page.getByRole('list', { name: 'Tasks' }).getByText('Details about Task 3'))
			.toBeVisible();
	});
});

describe('Table.svelte selection and highlight', () => {
	it('selects rows one by one and all visible rows at once', async () => {
		const selected = new SvelteSet<string | number>();
		await renderTable({ selection: { selected, label: (row: Row) => row.name } });

		await userEvent.click(page.getByRole('checkbox', { name: 'Select Task 2', exact: true }));
		expect([...selected]).toEqual([1]);

		const all = page.getByRole('checkbox', { name: 'Select all visible tasks' });
		await expect.element(all).toBePartiallyChecked();

		// "All" acts on the visible rows only.
		const search = page.getByRole('combobox', { name: 'Filter Tasks' });
		await userEvent.type(search, 'host:Webis');
		await userEvent.keyboard('{Enter}');
		await userEvent.click(all);
		// The 60 Webis rows, which include the row selected before.
		expect(selected.size).toBe(60);
		await userEvent.click(all);
		expect([...selected]).toEqual([]);
	});

	it('marks highlighted rows', async () => {
		const { container } = await renderTable({ highlight: (row: Row) => row.id < 3 });
		expect(container.querySelectorAll('tbody tr.highlight')).toHaveLength(3);
	});
});

describe('Table.svelte filters in the URL', () => {
	it('opens filtered when the URL has filters', async () => {
		router.page.url = new URL('http://localhost/tasks?filter=host:equals:PAN');
		const { bodyRows } = await renderTable();

		await expect.poll(bodyRows).toBe(60);
		await expect.element(page.getByRole('list', { name: 'Active filters' })).toBeInTheDocument();
	});

	it('ignores filters of the URL that do not fit the table', async () => {
		router.page.url = new URL('http://localhost/tasks?filter=nope:contains:x&filter=junk');
		const { bodyRows } = await renderTable();

		await expect.poll(bodyRows).toBe(120);
	});

	it('adds a history entry for a new filter, and keeps the rest of the URL', async () => {
		router.page.url = new URL('http://localhost/tasks?tab=all#top');
		const { search } = await renderTable();

		await userEvent.type(search, 'Task 50 Webis');
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => router.goto.mock.calls.length).toBe(1);
		const [url, options] = router.goto.mock.calls[0];
		expect(url.search).toBe('?tab=all&filter=*%3Acontains%3ATask+50+Webis');
		expect(url.hash).toBe('#top');
		expect(options).toMatchObject({ replace: false, shallow: true });
	});

	it('does not touch the URL without `urlParam`', async () => {
		const { search } = await renderTable({ urlParam: null });

		await userEvent.type(search, 'Task 50 Webis');
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => router.goto.mock.calls.length).toBe(0);
	});
});
