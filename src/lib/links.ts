/** Sites outside this app that several pages link to. */

export const DOCS_URL = 'https://docs.tira.io/';

/** The source code of TIRA, where problems are reported as issues. */
export const REPOSITORY_URL = 'https://github.com/tira-io/tira';

/**
 * The TIRA forum (Discourse). Its accounts are TIRA's accounts: the legacy backend signs users in
 * through it (Disraptor), and the Forum link of the header leads there.
 */
export const FORUM_URL = 'https://forum.tira.io/latest';

/**
 * Earlier hosts of TIRA. The backend still writes them into its links (e.g. of teams,
 * `https://www.tira.io/g/tira_vm_…`); the same pages are on the host of `FORUM_URL`. Not in the
 * list: hosts with pages of their own, like `archive.tira.io`.
 */
export const FORMER_TIRA_HOSTS: readonly string[] = ['www.tira.io', 'tira.io'];
