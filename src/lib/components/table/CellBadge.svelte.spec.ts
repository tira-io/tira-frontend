import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import CellBadge from './CellBadge.svelte';

const text = (value: string) => createRawSnippet(() => ({ render: () => `<span>${value}</span>` }));

describe('CellBadge.svelte', () => {
	it('stays inside a narrow cell and ends long text with an ellipsis', async () => {
		const cell = document.createElement('div');
		cell.style.width = '80px';
		document.body.append(cell);

		const screen = await render(CellBadge, {
			props: {
				children: text('Clickbait Challenge at SemEval'),
				title: 'Clickbait Challenge at SemEval'
			},
			target: cell
		});
		const badge = screen.container.querySelector<HTMLElement>('.badge');

		expect(badge?.getBoundingClientRect().width).toBeLessThanOrEqual(80);
		expect(badge?.scrollWidth).toBeGreaterThan(badge?.clientWidth ?? 0);
		expect(getComputedStyle(badge!).textOverflow).toBe('ellipsis');
		await expect.element(screen.getByTitle('Clickbait Challenge at SemEval')).toBeVisible();
		cell.remove();
	});
});
