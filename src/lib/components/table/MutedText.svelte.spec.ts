import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MutedText from './MutedText.svelte';

describe('MutedText.svelte', () => {
	it('greys only the given beginning and keeps the whole text', async () => {
		const screen = await render(MutedText, { props: { text: 'Touché 2021', muted: 'Touché ' } });

		expect(screen.container.textContent).toBe('Touché 2021');
		const muted = screen.container.querySelector<HTMLElement>('.muted');
		expect(muted?.textContent).toBe('Touché ');
		// The colour comes from the design tokens in app.css, which this test does not load.
		screen.container.style.setProperty('--color-text-muted', 'rgb(1, 2, 3)');
		expect(getComputedStyle(muted!).color).toBe('rgb(1, 2, 3)');
	});

	it('ignores a part that is not the beginning of the text', async () => {
		const screen = await render(MutedText, { props: { text: 'Touché 2021', muted: 'Other' } });

		expect(screen.container.textContent).toBe('Touché 2021');
		expect(screen.container.querySelector('.muted')).toBeNull();
	});
});
