/**
 * Placeholder content for the wizard until it is connected to the TIRA client API: the token, the
 * datasets a participant can choose and the files a "selected" upload shows.
 */

export const SAMPLE_TOKEN = 'tira-4f9c2a71e8d3b605';

export const SAMPLE_DATASETS = [
	{
		id: 'random',
		label: 'Random-10000 2023-05-14 (Analysis)',
		slug: 'test-random-10000-2023-05-14-20230516-test'
	},
	{
		id: 'valid',
		label: 'Validation 2023-02-21 (Training)',
		slug: 'archive-query-log/validation-20230221-training'
	}
];

export const SAMPLE_FILES = [
	{ name: 'run.txt.gz', size: '4.2 MB' },
	{ name: 'run-metadata.json', size: '2 KB' }
];

export const SAMPLE_MODELS = [
	'sentence-transformers/all-MiniLM-L6-v2',
	'google-bert/bert-base-uncased'
];

import { resolve } from '$app/paths';

/** Where the wizard's links lead. */
export const LINKS = {
	github: 'https://github.com',
	documentation: 'https://docs.tira.io',
	forum: resolve('/forum'),
	organizers: 'https://webis.de'
};
