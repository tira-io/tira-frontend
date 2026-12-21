import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { DockerEnvironment, RegistryCredentials } from '#lib/data/model.ts';
import RegistryPanel from './RegistryPanel.svelte';

const environment: DockerEnvironment = {
	images: [
		{ name: 'registry.webis.de/team/bm25:1', createdAt: '2025-01-01T12:00:00Z', size: 2_000_000 }
	],
	lastRefresh: '2025-01-01T12:00:00Z',
	help: '<p>Push to <a href="https://docs.tira.io">the registry</a>.</p><script>alert(1)</script>',
	irTask: false
};

function open(
	load = vi.fn(async (): Promise<RegistryCredentials | undefined> => ({
		user: 'tira-user',
		password: 'hunter2'
	}))
) {
	const onrefresh = vi.fn(async () => {});
	return {
		load,
		onrefresh,
		rendered: render(RegistryPanel, { environment, onrefresh, loadCredentials: load })
	};
}

describe('RegistryPanel.svelte', () => {
	it('loads the credentials only when asked, and drops them when hidden', async () => {
		const { load, rendered } = open();
		await rendered;
		await expect.element(page.getByText('registry.webis.de/team/bm25:1')).toBeVisible();
		expect(load).not.toHaveBeenCalled();

		await page.getByRole('button', { name: 'Show credentials' }).click();
		await expect.element(page.getByText('hunter2', { exact: true })).toBeVisible();
		await expect.element(page.getByText(/--password-stdin registry\.webis\.de$/)).toBeVisible();
		expect(load).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: 'Hide credentials' }).click();
		await expect.element(page.getByText('hunter2', { exact: true })).not.toBeInTheDocument();
	});

	it('says so when the team has no registry', async () => {
		await open(vi.fn(async () => undefined)).rendered;

		await page.getByRole('button', { name: 'Show credentials' }).click();
		await expect.element(page.getByText('Your team has no registry on this task.')).toBeVisible();
	});

	it('shows the organizers help as text with its links, never as markup', async () => {
		await open().rendered;

		await expect
			.element(page.getByRole('link', { name: 'the registry' }))
			.toHaveAttribute('href', expect.stringMatching(/^https:\/\/docs\.tira\.io\/?$/));
		expect(document.querySelector('.help script')).toBeNull();
	});

	it('asks the registry for new images on request only', async () => {
		const { onrefresh, rendered } = open();
		await rendered;
		expect(onrefresh).not.toHaveBeenCalled();

		await page.getByRole('button', { name: 'Check for new images' }).click();
		expect(onrefresh).toHaveBeenCalledOnce();
	});
});
