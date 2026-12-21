/**
 * The claim page's rules, kept apart from its components so they can be tested without a browser.
 *
 * The secret ID of an anonymous upload is kept in the URL's hash (`/claim#<id>`): browsers never
 * send the hash to a server, so it ends up in no access log, referrer or analytics, unlike a path
 * or query parameter. The TIRA client still prints links to `/claim-submission/<id>` (the old
 * frontend's page); that route forwards to the hash at once.
 */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';
import type { AnonymousSubmissionService } from '#lib/data/anonymous-submission-service.ts';
import type {
	ClaimTarget,
	Dataset,
	DatasetId,
	TaskId,
	UploadGroupDetails,
	UploadGroupId
} from '#lib/data/model.ts';
import type { SubmitAccess, Submitter } from '#lib/data/submission-service.ts';
import { describeFailure } from '../admin/failure.ts';

/** Generous enough for UUIDs and other opaque tokens; anything else is not an upload ID. */
const ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

/** Normalizes what the user pasted or the hash holds; `undefined` if it cannot be an upload ID. */
export function normalizeClaimId(value: string): string | undefined {
	let text = value.trim();
	// A pasted link of the old frontend, or of this page.
	const linked = /(?:\/claim-submission\/|\/claim#)([^/?#\s]+)/.exec(text);
	if (linked) text = linked[1];
	try {
		text = decodeURIComponent(text);
	} catch {
		return undefined;
	}
	return ID_PATTERN.test(text) ? text : undefined;
}

/** The upload ID in a URL hash such as `#0000…`; `undefined` if it holds none. */
export function claimIdFromHash(hash: string): string | undefined {
	return normalizeClaimId(hash.replace(/^#/, ''));
}

/** Where the ID waits while a guest signs in; see `rememberClaimId`. */
export const PENDING_CLAIM_KEY = 'tira-pending-claim';

type ClaimStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Keeps the ID for the browser tab while the user signs in on the backend (and the forum), which
 * returns to `/claim` without the hash. Session storage stays in this tab and is never sent to a
 * server; it is cleared when the tab closes. Fails silently where storage is blocked: the user then
 * pastes the ID again.
 */
export function rememberClaimId(id: string, storage: ClaimStorage | undefined = sessionStore()) {
	try {
		storage?.setItem(PENDING_CLAIM_KEY, id);
	} catch {
		// Storage blocked (e.g. private mode).
	}
}

/** The ID remembered before signing in, once: it is removed as it is read. */
export function takeRememberedClaimId(
	storage: ClaimStorage | undefined = sessionStore()
): string | undefined {
	try {
		const id = storage?.getItem(PENDING_CLAIM_KEY);
		storage?.removeItem(PENDING_CLAIM_KEY);
		return id ? normalizeClaimId(id) : undefined;
	} catch {
		return undefined;
	}
}

function sessionStore(): ClaimStorage | undefined {
	try {
		return globalThis.sessionStorage;
	} catch {
		return undefined;
	}
}

/** Like the old form: a name of at most 30 characters and a description of at most 500. */
export const GROUP_NAME_MAX = 30;
export const GROUP_DESCRIPTION_MAX = 500;

export interface NewGroupAnswers {
	name: string;
	description: string;
	paperUrl: string;
}

export type NewGroupErrors = Partial<Record<keyof NewGroupAnswers, string>>;

/**
 * The problems of a new upload group; empty if it can be created. The old form requires a name
 * and a description of the approach; the paper is optional but must be a web address.
 */
export function validateNewGroup(answers: NewGroupAnswers): NewGroupErrors {
	const errors: NewGroupErrors = {};
	const name = answers.name.trim();
	const description = answers.description.trim();
	const paperUrl = answers.paperUrl.trim();
	if (!name) errors.name = 'Enter a name for your approach.';
	else if (name.length > GROUP_NAME_MAX) {
		errors.name = `The name can have at most ${GROUP_NAME_MAX} characters.`;
	}
	if (!description) errors.description = 'Describe the approach that produced the run.';
	else if (description.length > GROUP_DESCRIPTION_MAX) {
		errors.description = `The description can have at most ${GROUP_DESCRIPTION_MAX} characters.`;
	}
	if (paperUrl && !/^https?:\/\/\S+$/i.test(paperUrl)) {
		errors.paperUrl = 'Enter a web address starting with https://, or leave it empty.';
	}
	return errors;
}

/** Where the claimed upload goes, from the form's choice. */
export function claimTarget(
	choice: 'existing-group' | 'new-group',
	groupId: UploadGroupId,
	answers: NewGroupAnswers
): ClaimTarget {
	return choice === 'existing-group'
		? { kind: 'existing-group', groupId }
		: {
				kind: 'new-group',
				name: answers.name.trim(),
				description: answers.description.trim(),
				paperUrl: answers.paperUrl.trim()
			};
}

/** Why the claim failed; the backend's message is kept, because it says what is wrong. */
export function describeClaimFailure(reason: unknown): string {
	if (reason instanceof DataSourceError) {
		switch (reason.kind) {
			case 'forbidden':
				return 'Your team may not claim this upload. Make sure you are a member of the team.';
			case 'not-found':
				return 'The upload or the upload group does not exist (any more).';
			case 'invalid-data':
				return reason.message;
			case 'server':
				return `TIRA did not claim the upload. ${reason.message}`;
		}
	}
	return describeFailure(reason);
}

/** What the claim page needs besides the anonymous uploads; the route passes `#lib/data`. */
export interface ClaimDeps {
	/** Pass `getAnonymousSubmissionService` from `#lib/data`. */
	readonly anonymous: () => Promise<AnonymousSubmissionService>;
	/** The dataset of the upload, for its name and task; `undefined` if unknown. */
	readonly getDataset: (
		id: DatasetId
	) => Promise<Pick<Dataset, 'id' | 'name' | 'task'> | undefined>;
	/** How the viewer can submit to the task (`SubmissionService.getSubmitAccess`). */
	readonly getSubmitAccess: (taskId: TaskId) => Promise<SubmitAccess>;
	/** The team's upload groups on the task (`SoftwareService.listUploadGroups`). */
	readonly listUploadGroups: (
		submitter: Submitter,
		taskId: TaskId
	) => Promise<UploadGroupDetails[]>;
}
