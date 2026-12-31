import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TeamSoftwareEntry } from '#lib/data/model.ts';
import SoftwareFacts from './SoftwareFacts.svelte';

const SOFTWARE: TeamSoftwareEntry = {
	id: '1',
	kind: 'docker',
	name: 'code',
	image: 'registry/image:1',
	tiraImage: 'registry/image:1-tira',
	reRanker: false,
	reRankingInput: false,
	inputSoftwareIds: [],
	huggingFaceModels: [],
	environmentVariables: [],
	mounts: [],
	workflowConfiguration: {},
	imported: false,
	codeUrl: 'https://github.com/team/code/tree/abc123/docker',
	workdir: '/app',
	networkOnRequest: true,
	tryRunMetadataUrl: 'https://api.tira.io/v1/anonymous/abc-123.zip',
	sourceCode: {
		branch: 'main',
		commit: 'abc123',
		remotes: [
			{
				name: 'origin',
				url: 'git@github.com:team/code.git',
				commitUrl: 'https://github.com/team/code/tree/abc123'
			}
		]
	}
};

describe('SoftwareFacts.svelte', () => {
	it('links to the code of a code submission and shows how it was built', async () => {
		await render(SoftwareFacts, { software: SOFTWARE, names: new Map() });

		await expect
			.element(page.getByRole('link', { name: 'https://github.com/team/code/tree/abc123/docker' }))
			.toHaveAttribute('href', 'https://github.com/team/code/tree/abc123/docker');
		await expect
			.element(page.getByRole('link', { name: 'git@github.com:team/code.git' }))
			.toHaveAttribute('href', 'https://github.com/team/code/tree/abc123');
		await expect
			.element(page.getByRole('link', { name: 'Download the metadata of the try-run' }))
			.toHaveAttribute('href', 'https://api.tira.io/v1/anonymous/abc-123.zip');
		for (const text of ['abc123', 'main', '/app', 'May be requested for a run']) {
			await expect.element(page.getByText(text, { exact: true })).toBeVisible();
		}
		await expect.element(page.getByText('Image in TIRA')).not.toBeInTheDocument();
	});

	it('hides the details of a collapsible submission until they are expanded', async () => {
		await render(SoftwareFacts, {
			software: { ...SOFTWARE, command: 'run.sh' },
			names: new Map(),
			collapsible: true
		});

		await expect.element(page.getByText('run.sh')).toBeVisible();
		await expect.element(page.getByText('/app')).not.toBeInTheDocument();
		await page.getByRole('button', { name: 'Expand to show all details' }).click();
		await expect.element(page.getByText('/app')).toBeVisible();
	});
});
