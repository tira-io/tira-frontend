/**
 * The form that starts a team's software on a dataset, like the run form of the old frontend
 * (`ExistingDockerSubmission.vue`): resources, the dataset (re-rankers: the runs to re-rank), a value
 * per declared environment variable, and the content of each declared mount.
 *
 * Kept apart from the dialog so the rules can be tested without a browser. Messages name a variable
 * or mount, never the value entered for it: values may be secrets (e.g. API keys).
 */
import type {
	ComputeResources,
	DatasetId,
	SoftwareMount,
	SoftwareRunRequest,
	TeamSoftwareEntry
} from '#lib/data/model.ts';

export const MOUNT_CHOICES = ['empty', 'output-of', 'upload'] as const;
export type MountChoice = (typeof MOUNT_CHOICES)[number];

export const MOUNT_CHOICE_LABELS: Record<MountChoice, string> = {
	empty: 'Empty directory',
	'output-of': 'Output of a run',
	upload: 'Upload a ZIP'
};

export interface MountInput {
	choice: MountChoice;
	/** For `output-of`. */
	runId: string;
	/** For `upload`. */
	file?: File;
}

export interface RunForm {
	resources: string;
	datasetId: DatasetId;
	reRankingDatasetId: DatasetId;
	environment: Record<string, string>;
	mounts: Record<string, MountInput>;
}

export type RunFormErrors = Partial<Record<string, string>>;

/** Field keys of `RunFormErrors` for the variables and mounts, which can have any name. */
export const envKey = (name: string) => `env:${name}`;
export const mountKey = (name: string) => `mount:${name}`;

/** An empty form for `software`; the smallest resources are preselected, like in the old form. */
export function initialRunForm(
	software: Pick<TeamSoftwareEntry, 'environmentVariables' | 'mounts'>,
	resources: readonly ComputeResources[]
): RunForm {
	return {
		resources: resources[0]?.id ?? '',
		datasetId: '',
		reRankingDatasetId: '',
		environment: Object.fromEntries(software.environmentVariables.map((name) => [name, ''])),
		mounts: Object.fromEntries(
			software.mounts.map((name) => [name, { choice: 'empty', runId: '' } satisfies MountInput])
		)
	};
}

/** What is missing or wrong, by field; empty if the form can be sent. */
export function validateRunForm(
	form: RunForm,
	software: Pick<TeamSoftwareEntry, 'reRanker' | 'environmentVariables' | 'mounts'>
): RunFormErrors {
	const errors: RunFormErrors = {};
	if (!form.resources) errors.resources = 'Choose the resources for the run.';
	if (software.reRanker) {
		if (!form.reRankingDatasetId) {
			errors.reRankingDatasetId = 'Choose which runs your software re-ranks.';
		}
	} else if (!form.datasetId) {
		errors.datasetId = 'Choose the dataset to run your software on.';
	}
	for (const name of software.environmentVariables) {
		if (!form.environment[name]?.trim()) errors[envKey(name)] = `${name} is required.`;
	}
	for (const name of software.mounts) {
		const mount = form.mounts[name];
		if (mount?.choice === 'output-of' && !mount.runId.trim()) {
			errors[mountKey(name)] = `Enter the ID of the run whose output is mounted as ${name}.`;
		} else if (mount?.choice === 'upload' && !isZip(mount.file)) {
			errors[mountKey(name)] = `Choose a .zip file with the content of ${name}.`;
		}
	}
	return errors;
}

/**
 * The request for a valid form. Re-rankers run on the dataset of the chosen runs, so their dataset
 * is left for the backend to derive; other software ignores the re-ranking choice.
 */
export function toRunRequest(
	form: RunForm,
	software: Pick<TeamSoftwareEntry, 'id' | 'reRanker' | 'environmentVariables' | 'mounts'>
): SoftwareRunRequest {
	const mounts = Object.fromEntries(
		software.mounts.map((name): [string, SoftwareMount] => {
			const mount = form.mounts[name];
			if (mount?.choice === 'output-of')
				return [name, { kind: 'output-of', runId: mount.runId.trim() }];
			if (mount?.choice === 'upload' && mount.file)
				return [name, { kind: 'upload', file: mount.file }];
			return [name, { kind: 'empty' }];
		})
	);
	return {
		softwareId: software.id,
		datasetId: software.reRanker ? '' : form.datasetId,
		resources: form.resources,
		...(software.reRanker ? { reRankingDatasetId: form.reRankingDatasetId } : {}),
		...(software.environmentVariables.length > 0
			? {
					environment: Object.fromEntries(
						software.environmentVariables.map((name) => [name, form.environment[name] ?? ''])
					)
				}
			: {}),
		...(software.mounts.length > 0 ? { mounts } : {})
	};
}

function isZip(file: File | undefined): boolean {
	return !!file && file.name.toLowerCase().endsWith('.zip');
}
