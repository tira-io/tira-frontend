/** What the UI derives from publications: how they relate to TIRA and where to read them. */
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { toFilter } from '#lib/components/table/filtering.ts';
import {
	EVENT_RELATIONS,
	type EventId,
	type EventRelation,
	type Publication,
	type PublicationPlatform,
	type TiraEvent
} from '#lib/data/model.ts';
import { withQuery } from '#lib/paths.ts';
import { shortName } from './events.ts';

/** How a publication relates to TIRA as a whole, with the label of its badge. */
export const RELATION_LABELS = {
	overview: 'Overview',
	participant: 'Participant',
	citing: 'Cites task',
	tira: 'Cites TIRA'
} as const;

/** The labels of all relations a publication has, each once. */
export function relationLabels({ events, citesTira }: Publication): string[] {
	return [
		...EVENT_RELATIONS.filter((relation) => events.some((event) => event.relation === relation)),
		...(citesTira ? (['tira'] as const) : [])
	].map((relation) => RELATION_LABELS[relation]);
}

/** The order in which a title links to a platform: the paper itself before catalogs that list it. */
const READING_ORDER: readonly PublicationPlatform[] = [
	'pdf',
	'doi',
	'ir-anthology',
	'dblp',
	'openalex'
];

/** Where the title of a publication leads. */
export function readingUrl({ links }: Publication): string | undefined {
	return READING_ORDER.map((platform) => links.find((link) => link.platform === platform)).find(
		(link) => link !== undefined
	)?.url;
}

/** The latest year first, then by title. */
export function newestPublicationsFirst(publications: readonly Publication[]): Publication[] {
	return publications.toSorted((a, b) => b.year - a.year || a.title.localeCompare(b.title, 'en'));
}

/** The papers of one event by how they relate to it, each group with the latest year first. */
export function papersByRelation(
	publications: readonly Publication[],
	eventId: EventId
): Record<EventRelation, Publication[]> {
	const sorted = newestPublicationsFirst(publications);
	const related = (relation: EventRelation) =>
		sorted.filter(({ events }) =>
			events.some((event) => event.eventId === eventId && event.relation === relation)
		);
	return {
		overview: related('overview'),
		participant: related('participant'),
		citing: related('citing')
	};
}

/** The catalog of publications, filtered by an event with the `eventColumn` of its table. */
export function publicationsPath(event: TiraEvent): ResolvedPathname {
	return withQuery(resolve('/events/publications'), {
		filter: toFilter('event', 'equals', shortName(event)).id
	});
}
