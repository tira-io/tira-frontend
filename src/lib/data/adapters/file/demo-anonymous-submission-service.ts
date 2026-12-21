/**
 * `AnonymousSubmissionService` for the file data source: nothing leaves the browser. It lets the
 * claim page be developed and tried without a backend.
 *
 * Two uploads are made up from the data file, the same on every load (none without datasets):
 * - `00000000-0000-4000-8000-000000000001` on the first dataset of an IR task (or the first
 *   dataset), with an `ir_metadata` document, a notebook and a Git repository;
 * - `00000000-0000-4000-8000-000000000002` on the next dataset, without metadata.
 *
 * Like the legacy backend, reading is public and claiming needs the signed-in `viewer` of the file,
 * as one of their teams (or their `<username>-default` team). An upload can be claimed more than
 * once. Downloads and notebooks do not exist, so their links point nowhere.
 */
import { DataSourceError } from '../../errors.ts';
import type { AnonymousSubmissionService } from '../../anonymous-submission-service.ts';
import type { AnonymousSubmission, Dataset, RunMetadata } from '../../model.ts';
import { readSignedOut } from './demo-session-service.ts';
import type { Snapshot } from './snapshot.ts';

export const DEMO_UPLOAD_WITH_METADATA = '00000000-0000-4000-8000-000000000001';
export const DEMO_UPLOAD_WITHOUT_METADATA = '00000000-0000-4000-8000-000000000002';

const METADATA_NAME = 'ir-metadata.yml';

const DEMO_METADATA: RunMetadata = {
	fields: {
		'schema version': '0.1',
		method: { retrieval: [{ name: 'BM25', method: 'pyterrier.BatchRetrieve', k1: 1.2, b: 0.75 }] },
		platform: { software: { libraries: { python: ['python-terrier==0.10.0'] } } },
		resources: { runtime: { 'total time': '12.3 s' } },
		implementation: {
			source: { repository: 'https://github.com/tira-io/tira', commit: '0a1b2c3' }
		}
	},
	raw: [
		'implementation:',
		'  source:',
		'    commit: 0a1b2c3',
		'    repository: https://github.com/tira-io/tira',
		'method:',
		'  retrieval:',
		'  - b: 0.75',
		'    k1: 1.2',
		'    method: pyterrier.BatchRetrieve',
		'    name: BM25',
		'platform:',
		'  software:',
		'    libraries:',
		'      python:',
		'      - python-terrier==0.10.0',
		'resources:',
		'  runtime:',
		'    total time: 12.3 s',
		'schema version: "0.1"',
		''
	].join('\n')
};

export function createDemoAnonymousSubmissionService(
	snapshot: Snapshot
): AnonymousSubmissionService {
	const uploads = new Map(seedUploads(snapshot).map((upload) => [upload.id, upload]));
	let groups = 0;

	return {
		async getSubmission(id) {
			return uploads.get(id.trim());
		},

		async getMetadata(id, name) {
			const upload = uploads.get(id.trim());
			return upload?.metadataNames.includes(name) ? DEMO_METADATA : undefined;
		},

		async claim(submitter, id, target) {
			const viewer = snapshot.viewer;
			if (!viewer || readSignedOut()) {
				throw new DataSourceError('unauthorized', 'Demo: sign in to claim an upload');
			}
			if (!uploads.has(id.trim())) {
				throw new DataSourceError('not-found', 'Demo: there is no upload with this ID');
			}
			const teams = [...viewer.teams, `${viewer.username}-default`];
			if (!teams.includes(submitter.teamId)) {
				throw new DataSourceError(
					'forbidden',
					`Demo: you are not a member of the team ${submitter.teamId}`
				);
			}
			if (target.kind === 'existing-group') {
				if (!target.groupId.trim()) {
					throw new DataSourceError('invalid-data', 'Demo: choose an upload group');
				}
				return target.groupId;
			}
			if (!target.name.trim()) {
				throw new DataSourceError('invalid-data', 'Demo: a new upload group needs a name');
			}
			groups += 1;
			return `demo-claimed-group-${groups}`;
		},

		getDownloadUrl: () => '#demo-anonymous-download',

		getNotebookUrl: (submission) =>
			submission.hasNotebook ? '#demo-anonymous-notebook' : undefined
	};
}

function seedUploads(snapshot: Snapshot): AnonymousSubmission[] {
	const irTasks = new Set(
		snapshot.tasks.filter((task) => task.type === 'ir').map((task) => task.id)
	);
	const first: Dataset | undefined =
		snapshot.datasets.find((dataset) => irTasks.has(dataset.task.id)) ?? snapshot.datasets[0];
	if (!first) return [];
	const second = snapshot.datasets.find((dataset) => dataset.id !== first.id);

	const uploads: AnonymousSubmission[] = [
		{
			id: DEMO_UPLOAD_WITH_METADATA,
			datasetId: first.id,
			createdAt: '2025-01-15',
			metadataNames: [METADATA_NAME],
			hasNotebook: true,
			gitRepository: 'https://github.com/tira-io/tira/tree/0a1b2c3'
		}
	];
	if (second) {
		uploads.push({
			id: DEMO_UPLOAD_WITHOUT_METADATA,
			datasetId: second.id,
			createdAt: '2025-02-03',
			metadataNames: [],
			hasNotebook: false
		});
	}
	return uploads;
}
