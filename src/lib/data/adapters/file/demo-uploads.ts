/**
 * The runs uploaded in the demo, and the upload groups created for them, shared by the demo
 * services: the submission service adds them, the software service lists the groups and the run
 * service the runs. Only the names are kept, never the content of a file. Everything is in memory
 * until the page reloads.
 */
export interface DemoUploadGroup {
	readonly id: string;
	readonly name: string;
	readonly renameTo?: string;
	readonly description?: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface DemoUploadedRun {
	readonly groupId: string;
	readonly datasetId: string;
}

interface TeamUploads {
	readonly groups: DemoUploadGroup[];
	readonly runs: DemoUploadedRun[];
}

const uploads = new Map<string, TeamUploads>();
let created = 0;

function uploadsOf(taskId: string, teamId: string): TeamUploads {
	const key = JSON.stringify([teamId, taskId]);
	let team = uploads.get(key);
	if (!team) uploads.set(key, (team = { groups: [], runs: [] }));
	return team;
}

export function addUploadGroup(
	taskId: string,
	teamId: string,
	group: Omit<DemoUploadGroup, 'id'>
): DemoUploadGroup {
	created += 1;
	const added = { ...group, id: `demo-group-${created}` };
	uploadsOf(taskId, teamId).groups.push(added);
	return added;
}

export function addUploadedRun(taskId: string, teamId: string, run: DemoUploadedRun): void {
	uploadsOf(taskId, teamId).runs.push(run);
}

/** In the order they were created. */
export function createdUploadGroups(taskId: string, teamId: string): readonly DemoUploadGroup[] {
	return uploadsOf(taskId, teamId).groups;
}

/** In the order they were uploaded. */
export function uploadedRuns(taskId: string, teamId: string): readonly DemoUploadedRun[] {
	return uploadsOf(taskId, teamId).runs;
}

/** For tests: forgets every upload. */
export function clearUploads(): void {
	uploads.clear();
}
