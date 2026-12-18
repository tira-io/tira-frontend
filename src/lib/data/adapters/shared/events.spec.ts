import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeEventCatalog, eventsFrom, LOGO_URLS, readEventFiles } from './events.ts';

const EVENT = { id: 'pan-clef-2025', name: 'PAN @ CLEF 2025', year: 2025 };
const OVERVIEW = {
	id: 'overview',
	title: 'Overview of PAN 2025',
	year: 2025,
	events: [{ id: 'pan-clef-2025', relation: 'overview' }],
	links: { doi: 'https://doi.org/10.5555/1', pdf: 'https://example.org/1.pdf' }
};
const CITING = {
	id: 'citing',
	title: 'A paper',
	year: 2026,
	citesTira: true,
	events: [{ id: 'pan-clef-2025', relation: 'citing' }]
};
const UNRELATED = { id: 'unrelated', title: 'Another paper', year: 2026, citesTira: true };

describe('events and publications', () => {
	it('reads events and counts their papers', async () => {
		const catalog = decodeEventCatalog({
			events: [
				{
					...EVENT,
					series: 'PAN',
					dates: { start: '2025-09-09', end: '2025-09-12' },
					location: { city: 'Madrid', country: 'Spain' },
					tasks: ['pan-2025']
				}
			],
			publications: [OVERVIEW, CITING, UNRELATED]
		});
		const source = eventsFrom(async () => catalog);

		expect(await source.listEvents()).toEqual([
			{
				...EVENT,
				series: 'PAN',
				dates: { start: '2025-09-09', end: '2025-09-12' },
				location: { city: 'Madrid', country: 'Spain' },
				taskIds: ['pan-2025'],
				overviewPaperCount: 1,
				paperCount: 2
			}
		]);
		const papers = await source.listEventPublications('pan-clef-2025');
		expect(papers.map(({ id }) => id)).toEqual(['overview', 'citing']);
		expect(await source.listPublications()).toHaveLength(3);
		expect(await source.listEventPublications('unknown')).toEqual([]);
	});

	it('serves the logo of an event with the app', () => {
		const logos = new Map([['clef25.png', '/_app/immutable/assets/clef25.abc123.png']]);
		const files = { events: [{ ...EVENT, logo: 'clef25.png' }], publications: [] };
		expect(decodeEventCatalog(files, logos).events[0].logo).toBe(
			'/_app/immutable/assets/clef25.abc123.png'
		);
		expect(() => decodeEventCatalog(files, new Map())).toThrow(
			'data/events.json[0].logo: no file "clef25.png" in data/logos/'
		);
	});

	it('lists the links of a publication in the order of the platforms', () => {
		const { publications } = decodeEventCatalog({ events: [EVENT], publications: [OVERVIEW] });
		expect(publications[0].links.map(({ platform }) => platform)).toEqual(['pdf', 'doi']);
	});

	it.each([
		[{ events: {}, publications: [] }, 'data/events.json: expected an array'],
		[{ events: [EVENT, EVENT], publications: [] }, 'the ID "pan-clef-2025" is used twice'],
		[
			{ events: [{ ...EVENT, tasks: ['pan-2025', 'pan-2025'] }], publications: [] },
			'data/events.json[0].tasks: "pan-2025" is listed twice'
		],
		[{ events: [], publications: [OVERVIEW] }, 'data/publications.json[0].events[0]'],
		[
			{
				events: [{ ...EVENT, dates: { start: '2025-09-12', end: '2025-09-09' } }],
				publications: []
			},
			'data/events.json[0].dates.end: must not be before start'
		],
		[
			{ events: [], publications: [{ ...UNRELATED, links: { doi: 'javascript:alert(1)' } }] },
			'data/publications.json[0].links.doi: must be an http(s) URL'
		]
	])('rejects invalid data with its path (%#)', (files, message) => {
		expect(() => decodeEventCatalog(files)).toThrow(message);
	});

	// A mistake in the files fails here, not on a page.
	it('accepts the files in data/', async () => {
		const { events, publications } = await readEventFiles();
		expect(events.length).toBeGreaterThan(0);
		expect(publications.length).toBeGreaterThan(0);
	});

	it('has no logo in data/logos/ that no event uses', async () => {
		const files = await import.meta
			.glob<unknown>('/data/events.json', { import: 'default' })
			['/data/events.json']();
		const used = new Set((files as { logo?: string }[]).flatMap(({ logo }) => logo ?? []));
		expect([...LOGO_URLS.keys()].filter((file) => !used.has(file))).toEqual([]);
	});

	// `npm run import:events` scales them down; a file copied in by hand would load on every visit.
	it('has only small logos in data/logos/', () => {
		const sizes = [...LOGO_URLS.keys()].map((file) => [file, statSync(`data/logos/${file}`).size]);
		expect(sizes.filter(([, size]) => Number(size) > 32_000)).toEqual([]);
	});

	// The app serves the logos from its own origin: opened on its own, an SVG runs its scripts there.
	it('has no SVG logo with scripts', () => {
		const svgs = import.meta.glob<string>('/data/logos/*.svg', {
			eager: true,
			query: '?raw',
			import: 'default'
		});
		for (const [path, svg] of Object.entries(svgs)) {
			expect(svg, path).not.toMatch(/<script|<foreignObject|\son\w+\s*=|javascript:/i);
		}
	});
});
