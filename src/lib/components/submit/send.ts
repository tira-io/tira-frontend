/** What the last step of the submit wizard sends to TIRA, and how its failures are explained. */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';
import type { TaskId } from '#lib/data/model.ts';
import type { SubmissionService, Submitter } from '#lib/data/submission-service.ts';
import { describeFailure } from '../admin/failure.ts';
import { runNameOf } from './run-fields.ts';
import type { WizardState } from './wizard.svelte.ts';

export interface SendContext {
	readonly taskId: TaskId;
	readonly submitter: Submitter;
	readonly submissions: () => Promise<SubmissionService>;
}

/** Sends what the wizard is about to send (`WizardState.sends`); rejects if TIRA refuses it. */
export async function send(wizard: WizardState, context: SendContext): Promise<void> {
	const service = await context.submissions();
	if (wizard.sends === 'model') {
		await service.mountHuggingFaceModel(
			context.submitter,
			context.taskId,
			wizard.huggingFaceModel.trim()
		);
	} else if (wizard.sends === 'run') {
		await sendRun(service, wizard, context);
	}
}

async function sendRun(
	service: SubmissionService,
	wizard: WizardState,
	{ taskId, submitter }: SendContext
): Promise<void> {
	const { file, datasetId, answers } = wizard;
	const { runUpload, runFields } = wizard.options;
	if (!file) throw new DataSourceError('invalid-data', 'There is no file to upload.');

	if (runUpload === 'described') {
		const metadata = Object.fromEntries(
			runFields.map(({ name }) => [name, answers[name]?.trim() ?? ''])
		);
		await service.uploadRun(submitter, taskId, {
			datasetId,
			file,
			displayName: runNameOf(runFields, answers),
			description: metadata['description'] || undefined,
			metadata
		});
		return;
	}

	if (wizard.newGroup) {
		const name = wizard.groupName.trim();
		const group = await service.createUploadGroup(submitter, taskId, {
			displayName: name,
			renameTo: wizard.naming === 'manual' ? wizard.fileName.trim() : undefined
		});
		// From here on the group exists, also if its first run is refused.
		wizard.useCreatedGroup({ id: group.id, name });
	}
	await service.uploadRun(submitter, taskId, { groupId: wizard.groupId, datasetId, file });
}

/** Why TIRA has not accepted it. The backend's message often says what is wrong with the file. */
export function describeSendFailure(reason: unknown, sends: WizardState['sends']): string {
	if (reason instanceof DataSourceError) {
		switch (reason.kind) {
			case 'forbidden':
				return `Your team may not submit this. ${reason.message}`;
			case 'server':
			case 'invalid-data':
			case 'unexpected-status':
				return sends === 'model'
					? `TIRA could not import the model. ${reason.message} You can also ask the organizers to add it.`
					: `TIRA did not accept the run. ${reason.message}`;
		}
	}
	return describeFailure(reason);
}
