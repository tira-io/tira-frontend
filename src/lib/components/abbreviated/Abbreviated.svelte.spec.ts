import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Abbreviated from './Abbreviated.svelte';

describe('Abbreviated.svelte', () => {
	it('keeps the whole text, and shows it as the tooltip', async () => {
		const text = 'generative-ai-authorship-verification-panclef-2026';
		const screen = await render(Abbreviated, { props: { text } });

		expect(screen.container.textContent?.trim()).toBe(text);
		expect(screen.container.querySelector('.abbreviated')?.getAttribute('title')).toBe(text);
		expect(screen.container.querySelector('.tail')?.textContent).toBe('-panclef-2026');
	});

	it('shortens in the middle when there is not enough room', async () => {
		const screen = await render(Abbreviated, {
			props: { text: 'generative-ai-authorship-verification-panclef-2026' }
		});
		const root = screen.container.querySelector<HTMLElement>('.abbreviated')!;
		root.style.width = '10rem';
		const head = root.querySelector<HTMLElement>('.head')!;

		expect(head.scrollHeight).toBeGreaterThan(head.clientHeight);
		expect(getComputedStyle(head).webkitLineClamp).toBe('1');
		expect(
			root.querySelector<HTMLElement>('.tail')!.getBoundingClientRect().right
		).toBeLessThanOrEqual(root.getBoundingClientRect().right);
	});

	it('greys only the given beginning', async () => {
		const screen = await render(Abbreviated, { props: { text: 'Touché 2021', muted: 'Touché ' } });

		expect(screen.container.textContent?.trim()).toBe('Touché 2021');
		const muted = screen.container.querySelector<HTMLElement>('.muted');
		expect(muted?.textContent).toBe('Touché ');
		// The colour comes from the design tokens in app.css, which this test does not load.
		screen.container.style.setProperty('--color-text-muted', 'rgb(1, 2, 3)');
		expect(getComputedStyle(muted!).color).toBe('rgb(1, 2, 3)');
	});

	it('greys a beginning that reaches into the end of a long text', async () => {
		const text = 'generative-ai-authorship-verification-panclef-2026';
		const muted = 'generative-ai-authorship-verification-panclef';
		const screen = await render(Abbreviated, { props: { text, muted } });

		const greyed = [...screen.container.querySelectorAll('.muted')].map((el) => el.textContent);
		expect(greyed.join('')).toBe(muted);
	});

	it('ignores a part that is not the beginning of the text', async () => {
		const screen = await render(Abbreviated, { props: { text: 'Touché 2021', muted: 'Other' } });

		expect(screen.container.textContent?.trim()).toBe('Touché 2021');
		expect(screen.container.querySelector('.muted')).toBeNull();
	});
});
