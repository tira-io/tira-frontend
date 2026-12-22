import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { fakeSearch } from './testing.ts';
import SearchBox from './SearchBox.svelte';

vi.mock('$app/paths', () => ({
	resolve: (path: string, params: Record<string, string> = {}) =>
		path.replace(/\[(\w+)\]/g, (_, name: string) => params[name])
}));

const input = page.getByRole('combobox', { name: 'Search TIRA' });
const list = page.getByRole('listbox', { name: 'Suggestions' });
const option = (name: string | RegExp) => page.getByRole('option', { name });

/** The links lead nowhere in a test; remembers where they would. */
async function show(service = fakeSearch(), props: { query?: string } = {}) {
	const visited: string[] = [];
	const { container } = await render(SearchBox, { service: async () => service, ...props });
	container.addEventListener('click', (event) => {
		const link = (event.target as Element).closest('a');
		if (link) visited.push(link.getAttribute('href')!);
		if (link) event.preventDefault();
	});
	container.addEventListener('submit', (event) => {
		if (!event.defaultPrevented) {
			visited.push(`submit ${new FormData(event.target as HTMLFormElement).get('q')}`);
		}
		event.preventDefault();
	});
	return { service, visited };
}

/**
 * Types without any pause. With `userEvent.type`, a busy computer may take longer between two keys
 * than the search waits for the next one.
 */
function typeQuickly(text: string) {
	const field = input.element() as HTMLInputElement;
	field.focus();
	for (let end = 1; end <= text.length; end += 1) {
		field.value = text.slice(0, end);
		field.dispatchEvent(new InputEvent('input', { bubbles: true }));
	}
}

describe('SearchBox.svelte', () => {
	it('suggests tasks, systems and datasets while typing', async () => {
		const { service } = await show();
		typeQuickly('touche');

		await expect.element(option(/^Touché 2024/)).toHaveAttribute('href', '/tasks/touche-2024');
		await expect
			.element(option(/^Touche BM25 1/))
			.toHaveAttribute('href', '/teams/webis/Touche%20BM25%201');
		await expect
			.element(option(/^Touché Test/))
			.toHaveAttribute('href', '/datasets/touche-2024-test');
		await expect.element(page.getByRole('group', { name: 'Systems 2' })).toBeVisible();
		await expect.element(page.getByRole('status')).toHaveTextContent('4 results');
		// Typed quickly, it is one search.
		expect(service.search.mock.calls.map(([query]) => query)).toEqual(['touche']);
	});

	it('marks what was typed', async () => {
		await show();
		typeQuickly('touche');

		await expect.element(option(/^Touché 2024/)).toBeVisible();
		expect(
			option(/^Touché 2024/)
				.element()
				.querySelector('mark')?.textContent
		).toBe('Touché');
	});

	it('opens a suggestion with the arrow keys and Enter', async () => {
		const { visited } = await show();
		await userEvent.type(input, 'touche');
		await expect.element(option(/^Touché 2024/)).toBeVisible();

		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		const second = option(/^Touche BM25 1/);
		await expect.element(second).toHaveAttribute('aria-selected', 'true');
		await expect.element(input).toHaveAttribute('aria-activedescendant', second.element().id);
		await userEvent.keyboard('{Enter}');

		expect(visited).toEqual(['/teams/webis/Touche%20BM25%201']);
		await expect.element(list).not.toBeInTheDocument();
	});

	it('goes around from the field to the last option, which shows all results', async () => {
		const { visited } = await show();
		await userEvent.type(input, 'touche');
		await expect.element(option(/^Touché 2024/)).toBeVisible();

		await userEvent.keyboard('{ArrowUp}');
		await expect.element(option(/All results/)).toHaveAttribute('aria-selected', 'true');
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(input).not.toHaveAttribute('aria-activedescendant');
		await userEvent.keyboard('{ArrowUp}{Enter}');

		expect(visited).toEqual(['/search?q=touche']);
	});

	it('searches with Enter, but not for nothing', async () => {
		const { visited } = await show();
		await userEvent.click(input);
		await userEvent.keyboard('{Enter}');
		expect(visited).toEqual([]);

		await userEvent.keyboard('touche{Enter}');
		expect(visited).toEqual(['submit touche']);
		await expect.element(list).not.toBeInTheDocument();
	});

	it('closes with Escape and when the focus leaves', async () => {
		await show();
		await userEvent.type(input, 'touche');
		await expect.element(list).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(list).not.toBeInTheDocument();
		await expect.element(input).toHaveValue('touche');

		await userEvent.keyboard('{ArrowDown}');
		await expect.element(list).toBeVisible();
		await userEvent.keyboard('{Tab}{Tab}');
		await expect.element(list).not.toBeInTheDocument();
	});

	it('says when nothing is found, or a kind could not be searched', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const service = fakeSearch();
		await show(service);
		await userEvent.type(input, 'nothing');
		await expect.element(list).toHaveTextContent('Nothing found for “nothing”');

		const answer = service.search('x');
		// Fails only when asked: a promise rejected earlier would count as unhandled.
		service.search.mockImplementationOnce(() => ({
			...answer,
			dataset: Promise.reject(new Error('down'))
		}));
		await userEvent.fill(input, 'touche');
		await expect.element(list).toHaveTextContent('Datasets could not be searched');
		await expect.element(option(/^Touché 2024/)).toBeVisible();
	});

	it('ignores the late answer to an earlier query', async () => {
		const service = fakeSearch();
		let answerLate = () => {};
		service.search.mockImplementationOnce(() => {
			const late = new Promise<never>((resolve) => {
				answerLate = () => resolve({ total: 99, hits: [] } as never);
			});
			return { task: late, system: late, dataset: late };
		});
		await show(service);
		await userEvent.type(input, 'old');
		await expect.poll(() => service.search.mock.calls.length).toBe(1);
		await userEvent.fill(input, 'touche');
		await expect.element(option(/^Touché 2024/)).toBeVisible();
		answerLate();
		await new Promise((resolve) => setTimeout(resolve, 20));

		await expect.element(page.getByRole('status')).toHaveTextContent('4 results');
	});

	it('follows the query of the page, and can be cleared', async () => {
		const { service } = await show(fakeSearch(), { query: 'touche' });
		await expect.element(input).toHaveValue('touche');
		await expect.element(list).not.toBeInTheDocument();

		await userEvent.click(page.getByRole('button', { name: 'Clear search' }));

		await expect.element(input).toHaveValue('');
		await expect.element(input).toHaveFocus();
		expect(service.prepare).toHaveBeenCalled();
		await expect
			.element(page.getByRole('button', { name: 'Clear search' }))
			.not.toBeInTheDocument();
	});
});
