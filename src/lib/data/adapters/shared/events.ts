/**
 * Events and publications, the same for every data source. Neither the current API nor the v1
 * target specification has them, and they change rarely, so they are two files,
 * `data/events.json` and `data/publications.json`, and the logos in `data/logos/` (all written by
 * `npm run import:events`). They are part of the build; a change needs a new deployment. Once an
 * API offers them, its adapter replaces `eventsFromFiles` with requests.
 *
 * The files are checked as strictly as the data file of the `file` source: a wrong value fails
 * with its path. `events.spec.ts` checks the files themselves, so a mistake fails the tests, not a
 * page.
 */
import type { DataSource } from '../../data-source.ts';
import { DataSourceError } from '../../errors.ts';
import {
	assertKnown,
	assertUnique,
	assertUniqueIds,
	checked,
	invalid,
	oneOf
} from '../../internal/decode.ts';
import { JsonObject, readArray } from '../../internal/json.ts';
import { httpUrlOrUndefined, isoDayOrUndefined } from '../../internal/normalize.ts';
import { once } from '../../internal/once.ts';
import {
	EVENT_RELATIONS,
	PUBLICATION_PLATFORMS,
	type DateRange,
	type Publication,
	type TiraEvent
} from '../../model.ts';

export const EVENTS_FILE = 'data/events.json';
export const PUBLICATIONS_FILE = 'data/publications.json';

export interface EventCatalog {
	readonly events: readonly TiraEvent[];
	readonly publications: readonly Publication[];
}

type EventMethods = Pick<DataSource, 'listEvents' | 'listPublications' | 'listEventPublications'>;

/** The parts of a `DataSource` that answer from `catalog`, e.g. one read from the files. */
export function eventsFrom(catalog: () => Promise<EventCatalog>): EventMethods {
	return {
		listEvents: async () => [...(await catalog()).events],
		listPublications: async () => [...(await catalog()).publications],
		listEventPublications: async (eventId) =>
			(await catalog()).publications.filter(({ events }) =>
				events.some((event) => event.eventId === eventId)
			)
	};
}

// Loaded only when a page needs events: the files are a chunk of their own.
const FILES = import.meta.glob<unknown>(['/data/events.json', '/data/publications.json'], {
	import: 'default'
});

/** Reads and checks the files once; every data source shares them. */
export const readEventFiles = once(async (): Promise<EventCatalog> => {
	const [events, publications] = await Promise.all(
		[EVENTS_FILE, PUBLICATIONS_FILE].map((file) => {
			const load = FILES[`/${file}`];
			if (!load) throw new DataSourceError('invalid-data', `${file} does not exist`);
			return load();
		})
	);
	return decodeEventCatalog({ events, publications });
});

export const eventsFromFiles: EventMethods = eventsFrom(readEventFiles);

/**
 * The URL of each file in `data/logos/`, by file name. The build serves them with the app, under a
 * name with a hash of their content, so browsers can keep them for good.
 */
export const LOGO_URLS: ReadonlyMap<string, string> = new Map(
	Object.entries(
		import.meta.glob<string>('/data/logos/*', { eager: true, query: '?url', import: 'default' })
	).map(([path, url]) => [path.slice('/data/logos/'.length), url])
);

/**
 * Checks the contents of both files. Every event a publication names must exist; an event's paper
 * counts follow from the publications. An event's `logo` names a file in `logos`.
 */
export function decodeEventCatalog(
	files: { events: unknown; publications: unknown },
	logos: ReadonlyMap<string, string> = LOGO_URLS
): EventCatalog {
	const publications = readArray(
		files.publications,
		PUBLICATIONS_FILE,
		decodePublication,
		'invalid-data'
	);
	const events = readArray(
		files.events,
		EVENTS_FILE,
		(event, path) => decodeEvent(event, path, publications, logos),
		'invalid-data'
	);
	assertUniqueIds(publications, PUBLICATIONS_FILE);
	assertUniqueIds(events, EVENTS_FILE);
	const eventIds = new Set(events.map(({ id }) => id));
	publications.forEach((publication, index) =>
		assertKnown(
			publication.events.map(({ eventId }) => eventId),
			eventIds,
			`${PUBLICATIONS_FILE}[${index}].events`,
			'event'
		)
	);
	return { events, publications };
}

/**
 * `{ "id": "…", "name": "PAN @ CLEF 2026", "year": 2026 }`, optionally with `fullName`, `series`,
 * `venue`, `dates: { "start", "end" }`, `location: { "city", "country" }`, `description`,
 * `website`, `logo` (a file in `data/logos/`) and `tasks` (IDs of tasks on TIRA; those the data
 * source does not know are left out).
 */
function decodeEvent(
	value: unknown,
	path: string,
	publications: readonly Publication[],
	logos: ReadonlyMap<string, string>
): TiraEvent {
	const json = JsonObject.from(value, path, 'invalid-data');
	const id = json.nonEmptyString('id');
	const location = json.optionalObject('location');
	const relations = publications.flatMap(({ events }) =>
		events.filter(({ eventId }) => eventId === id).map(({ relation }) => relation)
	);
	const logo = json.optionalNonEmptyString('logo');
	const taskIds = json.nonEmptyStrings('tasks');
	assertUnique(taskIds, `${path}.tasks`);
	return {
		id,
		name: json.nonEmptyString('name'),
		fullName: json.optionalNonEmptyString('fullName'),
		series: json.optionalNonEmptyString('series'),
		venue: json.optionalNonEmptyString('venue'),
		year: json.count('year'),
		dates: json.has('dates') ? decodeDateRange(json.object('dates')) : undefined,
		location: location && {
			city: location.nonEmptyString('city'),
			country: location.nonEmptyString('country')
		},
		description: json.optionalNonEmptyString('description'),
		website: checked(json, 'website', httpUrlOrUndefined, 'an http(s) URL'),
		logo:
			logo === undefined
				? undefined
				: (logos.get(logo) ?? invalid(`${path}.logo`, `no file "${logo}" in data/logos/`)),
		taskIds,
		overviewPaperCount: relations.filter((relation) => relation === 'overview').length,
		paperCount: relations.length
	};
}

function decodeDateRange(json: JsonObject): DateRange {
	const day = (key: string) =>
		checked(json, key, isoDayOrUndefined, 'a day like "2026-09-21"') ??
		invalid(`${json.path}.${key}`, 'is required');
	const range = { start: day('start'), end: day('end') };
	if (range.end < range.start) invalid(`${json.path}.end`, 'must not be before start');
	return range;
}

/**
 * `{ "id": "…", "title": "…", "year": 2026 }`, optionally with `venue`, `citesTira`,
 * `events: [{ "id": "event-id", "relation": "overview" }]` and `links: { "doi": "https://…" }`.
 */
function decodePublication(value: unknown, path: string): Publication {
	const json = JsonObject.from(value, path, 'invalid-data');
	const events = json.has('events')
		? json.array('events', (event, eventPath) => {
				const item = JsonObject.from(event, eventPath, 'invalid-data');
				return {
					eventId: item.nonEmptyString('id'),
					relation: oneOf(item, 'relation', EVENT_RELATIONS)
				};
			})
		: [];
	assertUnique(
		events.map(({ eventId }) => eventId),
		`${path}.events`
	);
	const links = json.optionalObject('links');
	return {
		id: json.nonEmptyString('id'),
		title: json.nonEmptyString('title'),
		year: json.count('year'),
		venue: json.optionalNonEmptyString('venue'),
		events,
		citesTira: json.optionalBoolean('citesTira') ?? false,
		links: PUBLICATION_PLATFORMS.flatMap((platform) => {
			const url = links && checked(links, platform, httpUrlOrUndefined, 'an http(s) URL');
			return url ? [{ platform, url }] : [];
		})
	};
}
