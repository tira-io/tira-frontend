import { describe, expect, it } from 'vitest';
import type { Publication, TiraEvent } from '#lib/data/model.ts';
import {
	newestPublicationsFirst,
	papersByRelation,
	publicationsPath,
	readingUrl,
	relationLabels
} from './publications.ts';

const publication = (title: string, extra: Partial<Publication> = {}): Publication => ({
	id: title,
	title,
	year: 2025,
	events: [],
	citesTira: false,
	links: [],
	...extra
});

describe('relationLabels', () => {
	it('names every relation once, in a fixed order', () => {
		const paper = publication('A', {
			citesTira: true,
			events: [
				{ eventId: 'pan-2025', relation: 'citing' },
				{ eventId: 'pan-2024', relation: 'citing' },
				{ eventId: 'touche-2025', relation: 'overview' }
			]
		});
		expect(relationLabels(paper)).toEqual(['Overview', 'Cites task', 'Cites TIRA']);
	});

	it('is empty for a publication without a relation', () => {
		expect(relationLabels(publication('A'))).toEqual([]);
	});
});

describe('readingUrl', () => {
	it('prefers the paper over catalogs that list it', () => {
		const paper = publication('A', {
			links: [
				{ platform: 'dblp', url: 'https://dblp.org/a' },
				{ platform: 'doi', url: 'https://doi.org/a' }
			]
		});
		expect(readingUrl(paper)).toBe('https://doi.org/a');
	});

	it('is undefined without links', () => {
		expect(readingUrl(publication('A'))).toBeUndefined();
	});
});

it('newestPublicationsFirst orders by year, then by title', () => {
	const papers = [publication('B'), publication('A', { year: 2024 }), publication('A2')];
	expect(newestPublicationsFirst(papers).map(({ title }) => title)).toEqual(['A2', 'B', 'A']);
});

it('papersByRelation looks at one event only', () => {
	const overview = publication('Overview', {
		events: [
			{ eventId: 'pan-2025', relation: 'overview' },
			{ eventId: 'pan-2024', relation: 'citing' }
		]
	});
	const citing = publication('Citing', { events: [{ eventId: 'pan-2025', relation: 'citing' }] });

	expect(papersByRelation([citing, overview], 'pan-2025')).toEqual({
		overview: [overview],
		participant: [],
		citing: [citing]
	});
	expect(papersByRelation([citing, overview], 'pan-2024')).toEqual({
		overview: [],
		participant: [],
		citing: [overview]
	});
});

it('publicationsPath filters the catalog by the short name of the event', () => {
	const event: TiraEvent = {
		id: 'pan-clef-2025',
		name: 'PAN @ CLEF 2025',
		series: 'PAN',
		year: 2025,
		taskIds: [],
		overviewPaperCount: 0,
		paperCount: 0
	};
	expect(publicationsPath(event)).toBe('/events/publications?filter=event%3Aequals%3APAN+2025');
});
