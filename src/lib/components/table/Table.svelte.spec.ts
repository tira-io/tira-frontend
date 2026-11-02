import type { ResolvedPathname } from '$app/types';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Table from './Table.svelte';
import type { Column } from './types';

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

function renderTable(props: Record<string, unknown> = {}) {
	const { container } = render(Table<Row>, {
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

describe('Table.svelte', () => {
	it('shows 100 rows per page by default and pages through the rest', async () => {
		const { bodyRows } = renderTable();

		await expect.poll(bodyRows).toBe(100);
		await expect.element(page.getByText('1–100 of 120')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();

		await userEvent.click(page.getByRole('button', { name: 'Next page' }));

		await expect.poll(bodyRows).toBe(20);
		await expect.element(page.getByText('101–120 of 120')).toBeVisible();
		await expect.element(page.getByText('Page 2 of 2')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
	});

	it('searches all columns and shows the filter as a pill', async () => {
		const { bodyRows, search } = renderTable();

		await userEvent.type(search, 'Task 50 Webis');
		await userEvent.keyboard('{Enter}');

		// Every word has to match, but each one may be in a different column.
		// "Task 51" has 50 submissions but is a PAN task, so only "Task 50" is left.
		await expect.poll(bodyRows).toBe(1);
		await expect.element(page.getByRole('status')).toHaveTextContent('1 of 120 rows');
		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.toHaveTextContent('Task 50 Webis');
	});

	it('filters a single column by a value picked from the suggestions', async () => {
		const { bodyRows, search } = renderTable();

		await userEvent.type(search, 'host:');
		await userEvent.click(page.getByRole('option', { name: /^Webis/ }));

		await expect.poll(bodyRows).toBe(60);
		await expect
			.element(page.getByRole('list', { name: 'Active filters' }))
			.toHaveTextContent('Host: Webis');
	});

	it('understands number comparisons and ranges', async () => {
		const { bodyRows, search } = renderTable();

		await userEvent.type(search, 'submissions:>=100');
		await userEvent.keyboard('{Enter}');
		await expect.poll(bodyRows).toBe(20);

		await userEvent.type(search, 'submissions:100..104');
		await userEvent.keyboard('{Enter}');
		await expect.poll(bodyRows).toBe(5);
	});

	it('removes the last filter with Backspace and a filter with its button', async () => {
		const { bodyRows, search } = renderTable();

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
		await expect.poll(bodyRows).toBe(100);
	});

	it('sorts a column and tells assistive technology', async () => {
		const { container } = renderTable();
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
		const { bodyRows, search } = renderTable();

		await userEvent.type(search, 'nothing matches this');
		await userEvent.keyboard('{Enter}');

		await expect.element(page.getByText('No rows match.')).toBeVisible();

		await userEvent.click(page.getByRole('button', { name: 'Clear all filters' }).first());
		await expect.poll(bodyRows).toBe(100);
	});

	it('goes back to the first page when the filters change', async () => {
		const { bodyRows, search } = renderTable();

		await userEvent.click(page.getByRole('button', { name: 'Next page' }));
		await expect.element(page.getByText('Page 2 of 2')).toBeVisible();

		await userEvent.type(search, 'host:');
		await userEvent.click(page.getByRole('option', { name: /^PAN/ }));

		await expect.poll(bodyRows).toBe(60);
		await expect.element(page.getByText('Page 1 of 1')).toBeVisible();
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
		renderTable({ columns: linked });

		await expect
			.element(page.getByRole('link', { name: 'Task 1', exact: true }))
			.toHaveAttribute('href', '/tasks/0');
		await expect.element(page.getByRole('link', { name: 'PAN' })).not.toBeInTheDocument();
	});

	it('does not link a cell whose href is undefined', async () => {
		renderTable({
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
		renderTable();

		await expect.element(page.getByRole('button', { name: 'New task' })).not.toBeInTheDocument();
	});

	it('runs the action when the button is clicked', async () => {
		const onclick = vi.fn();
		renderTable({ action: { label: 'New task', onclick } });

		await userEvent.click(page.getByRole('button', { name: 'New task' }));

		expect(onclick).toHaveBeenCalledOnce();
	});

	it('turns the action into a link when it has an href', async () => {
		renderTable({ action: { label: 'New task', href: '/tasks/new' as ResolvedPathname } });

		await expect
			.element(page.getByRole('link', { name: 'New task' }))
			.toHaveAttribute('href', '/tasks/new');
		await expect.element(page.getByRole('button', { name: 'New task' })).not.toBeInTheDocument();
	});
});
