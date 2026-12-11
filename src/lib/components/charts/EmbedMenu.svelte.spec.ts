import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import EmbedMenu from './EmbedMenu.svelte';

// The menu builds absolute addresses from the current page, which these tests replace.
const { router } = vi.hoisted(() => ({
	router: { page: { url: new URL('https://app.tira.io/tasks/t/compare/d') } }
}));
vi.mock('$app/state', () => ({ page: router.page }));

const props = {
	taskId: 'touche-2025',
	datasetId: 'touche-2025-test',
	systems: ['team-a', 'team b'],
	kind: 'precision-recall' as const,
	family: 'micro',
	title: 'TIRA: "Precision" vs recall'
};

async function openMenu() {
	await render(EmbedMenu, props);
	await page.getByRole('button', { name: 'Embed' }).click();
	return page.getByRole('textbox', { name: 'HTML code' });
}

describe('EmbedMenu.svelte', () => {
	it('shows an iframe of the embed page with the shown chart', async () => {
		const code = await openMenu();
		await expect.element(code).toBeVisible();
		const value = (code.element() as HTMLTextAreaElement).value;
		expect(value).toContain(
			'src="https://app.tira.io/embed/tasks/touche-2025/compare/touche-2025-test?systems=team-a%2Cteam+b&amp;chart=precision-recall&amp;family=micro"'
		);
		expect(value).toContain('title="TIRA: &quot;Precision&quot; vs recall"');
		expect(value).toContain('height="520"');
	});

	it('changes the height of the code', async () => {
		const code = await openMenu();
		// The radio buttons are hidden behind their labels, as segmented buttons.
		await page.getByText('Large', { exact: true }).click();
		await expect.element(page.getByRole('radio', { name: 'Large' })).toBeChecked();
		await expect
			.poll(() => (code.element() as HTMLTextAreaElement).value)
			.toContain('height="640"');
	});

	it('copies the code and says so', async () => {
		const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
		const code = await openMenu();
		await page.getByRole('button', { name: 'Copy code' }).click();
		await expect.element(page.getByRole('button', { name: 'Copied' })).toBeVisible();
		expect(writeText).toHaveBeenCalledWith((code.element() as HTMLTextAreaElement).value);
	});

	it('opens a preview of the embedded chart in a new tab', async () => {
		await openMenu();
		const preview = page.getByRole('link', { name: 'Preview' });
		await expect.element(preview).toHaveAttribute('target', '_blank');
		await expect
			.element(preview)
			.toHaveAttribute('href', expect.stringContaining('/embed/tasks/touche-2025/'));
	});
});
