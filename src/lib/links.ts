/** Sites outside this app that several pages link to. */

export const DOCS_URL = 'https://docs.tira.io/';

/** Pages of the documentation for participants, each at the section that answers the question. */
export const DOCS = {
	register: `${DOCS_URL}participants/participate.html#joining-a-task`,
	tutorial: `${DOCS_URL}participants/tutorial.html`,
	runApproach: `${DOCS_URL}participants/tiracli.html#tira-cli-run-local`,
	codeSubmission: `${DOCS_URL}participants/tiracli.html#tira-cli-code-submission`
} as const;

/** Where the documentation explains how to add a dataset with the command line client. */
export const DATASET_UPLOAD_DOCS_URL = new URL(
	'organizers/organizing-tasks.html#add-a-dataset',
	DOCS_URL
).href;

/** The organizer tutorial, which walks through `tira-cli dataset-submission`. */
export const DATASET_TUTORIAL_DOCS_URL = new URL('organizers/tutorial.html', DOCS_URL).href;

/** The source code of TIRA, where problems are reported as issues. */
export const REPOSITORY_URL = 'https://github.com/tira-io/tira';

/**
 * The TIRA forum (Discourse). Its accounts are TIRA's accounts: the legacy backend signs users in
 * through it (Disraptor), and the Forum link of the header leads there.
 */
export const FORUM_URL = 'https://forum.tira.io/latest';

/** The groups of the signed-in user in the forum, which include their teams. */
export const MY_GROUPS_URL = new URL('/g?type=my', FORUM_URL).href;

/** The page of the organizer's group in the forum. */
export function organizerGroupUrl(organizerId: string): string {
	return new URL(`/g/tira_org_${encodeURIComponent(organizerId)}`, FORUM_URL).href;
}

/**
 * Where to write a message to the organizers of a task: Discourse opens it addressed to the group
 * of the organizer, for users who are signed in to the forum.
 */
export function organizerContactUrl(organizerId: string, title: string): string {
	const url = new URL('/new-message', FORUM_URL);
	url.searchParams.set('username', `tira_org_${organizerId}`);
	url.searchParams.set('title', title);
	return url.href;
}

/**
 * Earlier hosts of TIRA. The backend still writes them into its links (e.g. of teams,
 * `https://www.tira.io/g/tira_vm_…`); the same pages are on the host of `FORUM_URL`. Not in the
 * list: hosts with pages of their own, like `archive.tira.io`.
 */
export const FORMER_TIRA_HOSTS: readonly string[] = ['www.tira.io', 'tira.io'];
