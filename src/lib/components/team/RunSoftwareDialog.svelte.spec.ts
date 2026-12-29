import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { SoftwareRunRequest, TeamSoftwareEntry } from '#lib/data/model.ts';
import RunSoftwareDialog from './RunSoftwareDialog.svelte';

const software = (changes: Partial<TeamSoftwareEntry> = {}): TeamSoftwareEntry => ({
	id: 'sw-1',
	kind: 'docker',
	name: 'bm25',
	reRanker: false,
	reRankingInput: false,
	inputSoftwareIds: [],
	huggingFaceModels: [],
	environmentVariables: [],
	mounts: [],
	workflowConfiguration: {},
	imported: false,
	...changes
});

function open(
	entry: TeamSoftwareEntry,
	onrun = vi.fn<(request: SoftwareRunRequest) => Promise<void>>(async () => {})
) {
	const onclose = vi.fn();
	return {
		onrun,
		onclose,
		rendered: render(RunSoftwareDialog, {
			software: entry,
			datasets: [{ id: 'ds-1', name: 'Test dataset' }],
			resources: [{ id: 'small-resources', label: 'Small' }],
			reRankingDatasets: [{ id: 'rr-1', name: 'BM25 top-100', sourceDatasetId: 'ds-1' }],
			onclose,
			onrun
		})
	};
}

const runButton = () => page.getByRole('button', { name: 'Run', exact: true });

describe('RunSoftwareDialog.svelte', () => {
	it('asks for the dataset and every declared variable before it runs', async () => {
		const { onrun, rendered } = open(software({ environmentVariables: ['API_KEY'] }));
		await rendered;

		await runButton().click();

		await expect
			.element(page.getByText('Choose the dataset to run your software on.'))
			.toBeVisible();
		await expect.element(page.getByText('API_KEY is required.')).toBeVisible();
		expect(onrun).not.toHaveBeenCalled();
	});

	it('runs with the chosen dataset, resources and variables', async () => {
		const { onrun, rendered } = open(software({ environmentVariables: ['API_KEY'] }));
		await rendered;

		await page.getByRole('combobox', { name: 'Dataset' }).selectOptions('ds-1');
		await page.getByRole('textbox', { name: 'API_KEY' }).fill('secret');
		await runButton().click();

		expect(onrun).toHaveBeenCalledWith({
			softwareId: 'sw-1',
			datasetId: 'ds-1',
			resources: 'small-resources',
			environment: { API_KEY: 'secret' }
		});
	});

	it('offers the runs to re-rank instead of a dataset for re-rankers', async () => {
		const { onrun, rendered } = open(software({ reRanker: true }));
		await rendered;

		await expect.element(page.getByRole('combobox', { name: 'Dataset' })).not.toBeInTheDocument();
		await page.getByRole('combobox', { name: 'Runs to re-rank' }).selectOptions('rr-1');
		await runButton().click();

		expect(onrun).toHaveBeenCalledWith(expect.objectContaining({ reRankingDatasetId: 'rr-1' }));
	});

	it('asks for a run ID when a directory mounts the output of a run', async () => {
		const { onrun, rendered } = open(software({ mounts: ['/models'] }));
		await rendered;

		await page.getByRole('combobox', { name: 'Dataset' }).selectOptions('ds-1');
		await page.getByText('Output of a run').click();
		await runButton().click();
		await expect
			.element(page.getByText('Enter the ID of the run whose output is mounted as /models.'))
			.toBeVisible();
		expect(onrun).not.toHaveBeenCalled();

		await page.getByRole('textbox', { name: 'Run ID' }).fill('2025-01-01-10-00-00');
		await runButton().click();
		expect(onrun).toHaveBeenCalledWith(
			expect.objectContaining({
				mounts: { '/models': { kind: 'output-of', runId: '2025-01-01-10-00-00' } }
			})
		);
	});

	it('shows why a run failed and stays open, without the values entered', async () => {
		const onrun = vi.fn(async () => {
			throw new Error('the worker queue is full');
		});
		const { onclose, rendered } = open(software({ environmentVariables: ['API_KEY'] }), onrun);
		await rendered;

		await page.getByRole('combobox', { name: 'Dataset' }).selectOptions('ds-1');
		await page.getByRole('textbox', { name: 'API_KEY' }).fill('secret');
		await runButton().click();

		const alert = page.getByRole('alert');
		await expect.element(alert).toMatchTextContent('the worker queue is full');
		await expect.element(alert).not.toMatchTextContent('secret');
		expect(onclose).not.toHaveBeenCalled();
	});
});
