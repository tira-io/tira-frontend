import { afterEach, describe, expect, it } from 'vitest';
import { createDemoSubmissionService } from './demo-submission-service.ts';
import { clearUploads, createdUploadGroups, uploadedRuns } from './demo-uploads.ts';

const SUBMITTER = { userId: 'demo-user', teamId: 'demo-team' };
const service = () =>
	createDemoSubmissionService({
		kind: 'user',
		username: 'demo-user',
		teams: ['demo-team'],
		organizerOf: [],
		admin: false
	});

afterEach(clearUploads);

describe('demo submission service', () => {
	it('keeps uploaded runs in the chosen group', async () => {
		const tira = service();
		const group = await tira.createUploadGroup(SUBMITTER, 't', { displayName: ' BM25 ' });

		await tira.uploadRun(SUBMITTER, 't', {
			groupId: group.id,
			datasetId: 'd',
			file: new Blob(['run'])
		});

		expect(group.displayName).toBe('BM25');
		expect(createdUploadGroups('t', 'demo-team').map(({ name }) => name)).toEqual(['BM25']);
		expect(uploadedRuns('t', 'demo-team')).toEqual([{ groupId: group.id, datasetId: 'd' }]);
		expect(uploadedRuns('t', 'other-team')).toEqual([]);
	});

	it('creates a group for a run that belongs to none', async () => {
		await service().uploadRun(SUBMITTER, 't', {
			datasetId: 'd',
			file: new Blob(['run']),
			displayName: 'bm25',
			description: 'BM25 with defaults',
			metadata: { run_id: 'bm25' }
		});

		const [group] = createdUploadGroups('t', 'demo-team');
		expect(group).toMatchObject({
			name: 'bm25',
			description: 'BM25 with defaults',
			metadata: { run_id: 'bm25' }
		});
		expect(uploadedRuns('t', 'demo-team')).toEqual([{ groupId: group.id, datasetId: 'd' }]);
	});

	it('refuses an empty file, and then lists nothing', async () => {
		await expect(
			service().uploadRun(SUBMITTER, 't', { datasetId: 'd', file: new Blob([]) })
		).rejects.toThrow('empty');
		expect(createdUploadGroups('t', 'demo-team')).toEqual([]);
	});
});
