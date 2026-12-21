/**
 * Rules and texts of the Submissions pages, kept apart from the components so they can be tested
 * without a browser.
 */
import type {
	DockerImage,
	ImportableSubmission,
	RegistryCredentials,
	SubmissionDetails,
	TaskId
} from '#lib/data/model.ts';
import { formatDateTime } from '#lib/format.ts';

/** The item `id` asks for, or the first one; `undefined` for an empty list. */
export function selectedOf<T extends { readonly id: string }>(
	items: readonly T[],
	id: string | null | undefined
): T | undefined {
	return items.find((item) => item.id === id) ?? items[0];
}

/** The re-ranking settings of a software or upload group on an IR task. */
export interface ReRankingFlags {
	/** Software only: it re-ranks the output of other software. */
	reRanker?: boolean;
	/** Its output can be the input of re-rankers. */
	reRankingInput: boolean;
}

export type DetailsErrors = Partial<Record<keyof SubmissionDetails, string>>;

/** What is wrong with the name, description and paper of a software or upload group. */
export function validateDetails(details: SubmissionDetails): DetailsErrors {
	const errors: DetailsErrors = {};
	if (!details.name.trim()) errors.name = 'Enter a name.';
	const paper = details.paperUrl.trim();
	if (paper && !isHttpUrl(paper)) errors.paperUrl = 'Enter a link that starts with https://.';
	return errors;
}

/** The details as they are sent: without surrounding spaces. */
export function trimDetails<T extends SubmissionDetails>(details: T): T {
	return {
		...details,
		name: details.name.trim(),
		description: details.description.trim(),
		paperUrl: details.paperUrl.trim()
	};
}

export interface NewSoftwareInput {
	image: string;
	command: string;
}

/** What is missing for a new Docker software, like the old form's rules. */
export function validateNewSoftware(
	input: NewSoftwareInput
): Partial<Record<keyof NewSoftwareInput, string>> {
	const errors: Partial<Record<keyof NewSoftwareInput, string>> = {};
	if (!input.image.trim()) errors.image = 'Choose or enter the Docker image to run.';
	if (!input.command.trim()) errors.command = 'Enter the command that runs your software.';
	return errors;
}

/** Hugging Face models from a field that lists them separated by commas, spaces or lines. */
export function parseModels(text: string): string[] {
	return [...new Set(text.split(/[\s,]+/).filter(Boolean))];
}

/**
 * The team's submissions of `kind` in other tasks, which can be imported into `taskId`, ordered by
 * task and name, like the old import form offered them.
 */
export function importableInto(
	submissions: readonly ImportableSubmission[],
	kind: ImportableSubmission['kind'],
	taskId: TaskId
): ImportableSubmission[] {
	return submissions
		.filter((submission) => submission.kind === kind && submission.taskId !== taskId)
		.toSorted((a, b) => a.taskId.localeCompare(b.taskId) || a.name.localeCompare(b.name));
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * A time as the backend states it: written out if it is ISO 8601 (v1, demo), as it is otherwise
 * (legacy, e.g. `01.05. at 10:11:12`).
 */
export function formatBackendTime(value: string): string {
	return ISO_DATE_TIME.test(value) ? formatDateTime(value) : value;
}

/** The registry the team's images are in, e.g. `registry.webis.de`; `undefined` if unknown. */
export function registryHost(images: readonly Pick<DockerImage, 'name'>[]): string | undefined {
	for (const { name } of images) {
		const [first, ...rest] = name.split('/');
		// A registry host has a dot or a port, unlike a Docker Hub account (`library/ubuntu`).
		if (rest.length > 0 && first && /[.:]/.test(first)) return first;
	}
	return undefined;
}

/**
 * The command that signs Docker in to the team's registry. The password is read from standard
 * input, so it does not end up in the shell history.
 */
export function dockerLoginCommand(
	credentials: RegistryCredentials,
	host: string | undefined
): string {
	const target = host ? ` ${host}` : '';
	return `echo '${credentials.password.replaceAll("'", `'\\''`)}' | docker login --username '${credentials.user.replaceAll("'", `'\\''`)}' --password-stdin${target}`;
}

/** The size of an image, e.g. `1.2 GB`. */
export function formatImageSize(bytes: number): string {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let value = bytes;
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit += 1;
	}
	return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
}

function isHttpUrl(value: string): boolean {
	try {
		const { protocol } = new URL(value);
		return protocol === 'https:' || protocol === 'http:';
	} catch {
		return false;
	}
}
