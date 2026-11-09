import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Dataset } from '#lib/data/index.ts';
import DatasetDetails from './DatasetDetails.svelte';

// Like `pairwise-20250309-test` on tira.io: inputs and truths are the same file.
const url = 'https://zenodo.org/records/14996733/files/pairwise-test-inputs.zip';
const dataset: Dataset = {
	id: 'pairwise-20250309-test',
	name: 'pairwise',
	task: { id: 'task', name: 'Task' },
	visibility: 'confidential',
	irDatasetsIds: ['a/b', 'a/b'],
	downloads: [
		{ part: 'inputs', source: 'Zenodo', url },
		{ part: 'truths', source: 'Zenodo', url }
	],
	files: [
		{ kind: 'directory', name: '$inputDir', truncated: false, children: [] },
		{ kind: 'directory', name: '$inputDir', truncated: false, children: [] }
	]
};

describe('DatasetDetails.svelte', () => {
	it('shows downloads, IDs and mount points that repeat', async () => {
		await render(DatasetDetails, { dataset });

		await expect
			.element(page.getByRole('link', { name: 'Zenodo (inputs)' }))
			.toHaveAttribute('href', url);
		await expect
			.element(page.getByRole('link', { name: 'Zenodo (truths)' }))
			.toHaveAttribute('href', url);
		expect(page.getByRole('link', { name: 'a/b' }).elements()).toHaveLength(2);
		expect(page.getByText('$inputDir').elements()).toHaveLength(2);
	});
});
