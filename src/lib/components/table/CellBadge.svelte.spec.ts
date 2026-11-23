import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import CellBadge from './CellBadge.svelte';

describe('CellBadge.svelte', () => {
	it('stays inside a narrow cell and shortens long text in the middle', async () => {
		const cell = document.createElement('div');
		cell.style.width = '80px';
		document.body.append(cell);

		const text = 'Clickbait Challenge at SemEval';
		const screen = await render(CellBadge, { props: { text }, target: cell });
		const badge = screen.container.querySelector<HTMLElement>('.badge');
		const head = badge?.querySelector<HTMLElement>('.head');

		expect(badge?.getBoundingClientRect().width).toBeLessThanOrEqual(80);
		expect(head?.scrollHeight).toBeGreaterThan(head?.clientHeight ?? 0);
		await expect.element(screen.getByTitle(text)).toBeVisible();
		cell.remove();
	});
});
