/**
 * Writes `data/events.json`, `data/publications.json` and `data/logos/` from the TIRA publications
 * bundle (`tira_publications.json` and its `logos/`, made by `build_publications_package.py` in
 * the corpus-tira-integration repository):
 *
 *     npm run import:events -- path/to/data/tira_publications.json [path/to/logos]
 *
 * The logos default to `../logos` next to the JSON file, as in the bundle. Raster images are scaled
 * down to the size the event page shows them at (sharp displays included) and stored as WebP; SVGs
 * are kept as they are. A logo several events share (e.g. the CLEF logo of a year) is stored once,
 * named after the file it came from.
 *
 * Only what the bundle says is taken over; nothing is guessed. Unexpected values stop the import,
 * so a changed bundle format is noticed. The app checks the written files again when it loads them
 * (`src/lib/data/adapters/shared/events.ts`).
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { format, resolveConfig } from 'prettier';
import sharp from 'sharp';

const LOGO_DIR = 'data/logos';
/**
 * The largest logo in pixels: three times the inside of its tile in `EntityHeader` (about 104 × 56
 * CSS pixels), so it stays sharp on displays with three device pixels to one CSS pixel.
 */
const LOGO_SIZE = { width: 312, height: 168 };
/** What an SVG served by the frontend's own origin must not contain: opened on its own, it runs. */
const ACTIVE_SVG_CONTENT = /<script|<foreignObject|\son\w+\s*=|javascript:/i;

interface BundleEvent {
	id: string;
	name: string;
	url: string | null;
	/** `Valencia, Spain` */
	location: string | null;
	/** `September 23-26, 2013` */
	dates: string | null;
	years: number[];
	logo_url: string | null;
	/** In the bundle's `logos/`. */
	logo_file: string | null;
	overview_papers: string[];
}

interface BundlePublication {
	id: string;
	kind: 'overview' | 'notebook' | 'citing';
	title: string;
	year: number | null;
	venue?: string | null;
	event_id?: string;
	/** Of an overview paper: the TIRA tasks it describes. */
	tasks?: string[];
	related_overview_papers?: string[];
	cites_overview?: string[];
	/** Papers about TIRA itself that the publication cites. */
	cites_seeds?: string[];
	pdf_url?: string;
	ir_anthology_url?: string;
	dblp_url?: string;
	doi?: string | null;
	dois?: string[];
	openalex_ids?: string[];
}

interface Bundle {
	events: BundleEvent[];
	publications: BundlePublication[];
}

type Relation = 'overview' | 'participant' | 'citing';

const RELATION_OF_KIND: Record<BundlePublication['kind'], Relation> = {
	overview: 'overview',
	notebook: 'participant',
	citing: 'citing'
};

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

async function main(bundlePath: string | undefined, logoPath: string | undefined): Promise<void> {
	if (!bundlePath) {
		throw new Error(
			'Usage: npm run import:events -- path/to/tira_publications.json [path/to/logos]'
		);
	}
	const bundle = JSON.parse(await readFile(bundlePath, 'utf8')) as Bundle;
	const logos = await copyLogos(
		bundle.events,
		logoPath ?? resolve(dirname(bundlePath), '../logos')
	);

	const overviews = new Map(
		bundle.publications.filter(({ kind }) => kind === 'overview').map((paper) => [paper.id, paper])
	);
	const eventOfOverview = (id: string) =>
		overviews.get(id)?.event_id ?? fail(`overview paper "${id}" is unknown or has no event`);

	const events = bundle.events.map((event) => toEvent(event, overviews, logos.get(event.id)));
	const skipped: string[] = [];
	const publications = bundle.publications.flatMap((paper) => {
		if (paper.year === null) {
			skipped.push(`${paper.id} (no year)`);
			return [];
		}
		return [toPublication(paper, eventOfOverview)];
	});

	await writeJson('data/events.json', events);
	await writeJson('data/publications.json', publications);
	const logoCount = new Set(logos.values()).size;
	console.log(`${events.length} events, ${publications.length} publications, ${logoCount} logos.`);
	if (skipped.length > 0) console.log(`Skipped ${skipped.length}: ${skipped.join(', ')}`);
}

/**
 * Writes the logos to `data/logos/`, replacing the ones there, and returns the file name of each
 * event's logo. Files with the same content are stored once: named after their event, or, if
 * several events share them, after the file they came from (e.g. `logo-clef25.png`).
 */
async function copyLogos(events: BundleEvent[], from: string): Promise<Map<string, string>> {
	const groups = new Map<string, { source: string; content: Buffer; events: BundleEvent[] }>();
	for (const event of events) {
		if (!event.logo_file) continue;
		const source = join(from, event.logo_file);
		const content = await readFile(source);
		if (extname(source) === '.svg' && ACTIVE_SVG_CONTENT.test(content.toString('utf8'))) {
			fail(`${source}: an SVG logo must not contain scripts, event handlers or foreign objects`);
		}
		const hash = createHash('sha256').update(content).digest('hex');
		const group = groups.get(hash) ?? { source, content, events: [] };
		group.events.push(event);
		groups.set(hash, group);
	}

	await rm(LOGO_DIR, { recursive: true, force: true });
	await mkdir(LOGO_DIR, { recursive: true });
	const logos = new Map<string, string>();
	const taken = new Set<string>();
	for (const { source, content, events: sharing } of groups.values()) {
		const [first] = sharing;
		const svg = extname(source).toLowerCase() === '.svg';
		const extension = svg ? '.svg' : '.webp';
		const shared = sharing.length > 1 ? originalName(first) : undefined;
		const name = shared && !taken.has(shared + extension) ? shared : first.id;
		if (taken.has(name + extension)) fail(`two logos would be named ${name}${extension}`);
		taken.add(name + extension);
		await writeFile(join(LOGO_DIR, name + extension), svg ? content : await scaledDown(content));
		for (const event of sharing) logos.set(event.id, name + extension);
	}
	return logos;
}

/** A raster image no larger than `LOGO_SIZE`, as WebP, with transparency where it had any. */
function scaledDown(image: Buffer): Promise<Buffer> {
	return sharp(image)
		.resize({ ...LOGO_SIZE, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 90, effort: 6 })
		.toBuffer();
}

/** `logo-clef25` for `https://…/logo-clef25.png`. */
function originalName(event: BundleEvent): string | undefined {
	if (!event.logo_url) return undefined;
	const path = new URL(event.logo_url).pathname;
	const name = basename(path, extname(path))
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	return name || undefined;
}

function toEvent(
	event: BundleEvent,
	overviews: ReadonlyMap<string, BundlePublication>,
	logo: string | undefined
) {
	// `PAN @ CLEF 2025`: the lab PAN at the conference CLEF.
	const hosted = /^(.+?) @ (.+?) \d{4}$/.exec(event.name);
	// `SCOLIA 2026 (International Workshop on Scholarly Information Access)`
	const spelledOut = /^(.+?) \((.+)\)$/.exec(event.name);
	const [year, ...otherYears] = event.years;
	if (year === undefined || otherYears.length > 0) fail(`${event.id}: expected one year`);
	// The tasks the event's overview papers describe, as the prototype shows them.
	const taskIds = [
		...new Set(event.overview_papers.flatMap((id) => overviews.get(id)?.tasks ?? []))
	];
	return {
		id: event.id,
		name: spelledOut?.[1] ?? event.name,
		...(spelledOut ? { fullName: spelledOut[2] } : {}),
		...(hosted ? { series: hosted[1], venue: hosted[2] } : {}),
		year,
		...(event.dates ? { dates: toDateRange(event.dates, event.id) } : {}),
		...(event.location ? { location: toLocation(event.location, event.id) } : {}),
		...(event.url ? { website: event.url } : {}),
		...(logo ? { logo } : {}),
		...(taskIds.length > 0 ? { tasks: taskIds } : {})
	};
}

/** `September 5-9, 2022` → `{ start: '2022-09-05', end: '2022-09-09' }` */
function toDateRange(text: string, eventId: string) {
	const match = /^(\w+) (\d{1,2})-(\d{1,2}), (\d{4})$/.exec(text);
	const month = match && MONTHS.indexOf(match[1]) + 1;
	if (!match || !month) fail(`${eventId}: dates "${text}" have an unknown format`);
	const day = (value: string) =>
		`${match[4]}-${String(month).padStart(2, '0')}-${value.padStart(2, '0')}`;
	return { start: day(match[2]), end: day(match[3]) };
}

function toLocation(text: string, eventId: string) {
	const comma = text.lastIndexOf(', ');
	if (comma < 0) fail(`${eventId}: location "${text}" is not "City, Country"`);
	return { city: text.slice(0, comma), country: text.slice(comma + 2) };
}

function toPublication(paper: BundlePublication, eventOfOverview: (id: string) => string) {
	const relation =
		RELATION_OF_KIND[paper.kind] ?? fail(`${paper.id}: unknown kind "${paper.kind}"`);
	const eventIds =
		paper.kind === 'overview'
			? [paper.event_id ?? fail(`${paper.id}: an overview paper needs an event`)]
			: (paper.kind === 'notebook' ? paper.related_overview_papers : paper.cites_overview)?.map(
					eventOfOverview
				);
	const events = [...new Set(eventIds ?? [])].map((id) => ({ id, relation }));
	const links = {
		pdf: paper.pdf_url,
		'ir-anthology': paper.ir_anthology_url,
		dblp: paper.dblp_url,
		doi: doiUrl(paper.doi ?? paper.dois?.[0]),
		openalex: paper.openalex_ids?.[0] && `https://openalex.org/${paper.openalex_ids[0]}`
	};
	return {
		id: paper.id,
		title: paper.title.trim(),
		year: paper.year,
		...(paper.venue ? { venue: paper.venue } : {}),
		...(paper.cites_seeds?.length ? { citesTira: true } : {}),
		...(events.length > 0 ? { events } : {}),
		links: Object.fromEntries(Object.entries(links).filter(([, url]) => url))
	};
}

function doiUrl(doi: string | null | undefined): string | undefined {
	if (!doi) return undefined;
	return doi.startsWith('http') ? doi : `https://doi.org/${doi}`;
}

async function writeJson(path: string, value: unknown): Promise<void> {
	const options = await resolveConfig(path);
	await writeFile(path, await format(JSON.stringify(value), { ...options, filepath: path }));
}

function fail(message: string): never {
	throw new Error(message);
}

await main(process.argv[2], process.argv[3]);
