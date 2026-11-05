/**
 * Mock data for the task list, generated deterministically.
 * Replace it with data from the TIRA API once the backend is connected.
 */

export type Host = 'PAN' | 'Touché' | 'Webis' | 'Other';

export type Task = {
	id: string;
	name: string;
	description: string;
	submissions: number;
	datasets: number;
	host: Host;
	/** Whether the task is highlighted at the top of the task list. */
	featured: boolean;
};

const BASE_TASKS: { name: string; description: string; host: Host }[] = [
	{
		name: 'Advertisement in Retrieval-Augmented Generation',
		description:
			'Detect and/or generate advertisements in retrieval augmented generated responses.',
		host: 'Touché'
	},
	{
		name: 'Archive Query Log',
		description: 'Queries and search result pages collected from the Internet Archive.',
		host: 'Webis'
	},
	{
		name: 'Author Diarization',
		description: 'Segment a multi-author document by who wrote each part.',
		host: 'PAN'
	},
	{
		name: 'Author Masking',
		description: 'Rewrite a text so its author is harder to identify.',
		host: 'PAN'
	},
	{
		name: 'Author Profiling',
		description: 'Infer author traits from the text they wrote.',
		host: 'PAN'
	},
	{
		name: 'Authorship Attribution',
		description: 'Assign a text to one of several candidate authors.',
		host: 'PAN'
	},
	{
		name: 'Authorship Verification',
		description: 'Decide whether two texts were written by the same author.',
		host: 'PAN'
	},
	{
		name: 'Argument Retrieval',
		description: 'Retrieve pro and con arguments for controversial topics.',
		host: 'Touché'
	},
	{
		name: 'Image Retrieval for Arguments',
		description: 'Find images that support a stance on a topic.',
		host: 'Touché'
	},
	{
		name: 'Human Value Detection',
		description: 'Identify the human values an argument draws on.',
		host: 'Touché'
	},
	{
		name: 'Plagiarism Detection',
		description: 'Find reused passages between source and suspicious documents.',
		host: 'PAN'
	},
	{
		name: 'Style Change Detection',
		description: 'Find the positions where the writing style changes within a document.',
		host: 'PAN'
	},
	{
		name: 'Generative AI Authorship Verification',
		description: 'Tell human-written texts apart from machine-generated ones.',
		host: 'PAN'
	},
	{
		name: 'Clickbait Spoiling',
		description: 'Generate a short text that spoils the promise of a clickbait post.',
		host: 'Webis'
	},
	{
		name: 'Query Segmentation',
		description: 'Split a web search query into meaningful segments.',
		host: 'Webis'
	},
	{
		name: 'Web Archive Retrieval',
		description: 'Search archived web pages for a given information need.',
		host: 'Webis'
	},
	{
		name: 'Cross-Lingual Retrieval',
		description: 'Retrieve documents in one language for queries in another.',
		host: 'Other'
	},
	{
		name: 'Math Information Retrieval',
		description: 'Find answers to math questions that contain formulas.',
		host: 'Other'
	},
	{
		name: 'Scientific Table Search',
		description: 'Retrieve tables from scientific papers for a query.',
		host: 'Other'
	},
	{
		name: 'Conversational Search',
		description: 'Answer follow-up questions in a multi-turn search dialogue.',
		host: 'Other'
	}
];

/** The current edition of these tasks is featured. */
const FEATURED = new Set([
	'Archive Query Log',
	'Generative AI Authorship Verification',
	'Advertisement in Retrieval-Augmented Generation',
	'Argument Retrieval',
	'Image Retrieval for Arguments',
	'Conversational Search',
	'Math Information Retrieval',
	'Scientific Table Search',
	'Cross-Lingual Retrieval'
]);

const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];

/** A small seeded random number generator, so the mock data is the same on every load. */
function mulberry32(seed: number) {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const slugify = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

function generate(): Task[] {
	const random = mulberry32(2026);
	return BASE_TASKS.flatMap((base) =>
		YEARS.map((year) => {
			const name = `${base.name} ${year}`;
			return {
				id: slugify(name),
				name,
				description: base.description,
				submissions: random() < 0.15 ? 0 : Math.floor(random() ** 2 * 1200),
				datasets: 1 + Math.floor(random() ** 2 * 50),
				host: base.host,
				featured: year === YEARS.at(-1) && FEATURED.has(base.name)
			};
		})
	);
}

export const tasks: Task[] = generate();
