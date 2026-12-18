/** The columns publication tables are put together from. `PublicationTable` renders their cells. */
import type { EventId, Publication, TiraEvent } from '#lib/data/index.ts';
import { EVENT_RELATION_LABELS, PUBLICATION_PLATFORM_LABELS } from '#lib/data/labels.ts';
import { seriesName, shortName } from '#lib/events/events.ts';
import { relationLabels } from '#lib/events/publications.ts';
import { NOT_LISTED } from '../table/columns.ts';
import type { Column } from '../table/types.ts';

type PublicationColumn = Column<Publication>;

/** A column whose cells hold several values, each of which can be filtered. */
function multiValueColumn(
	column: Omit<PublicationColumn, 'value' | 'values' | 'type'>,
	values: (publication: Publication) => readonly string[]
): PublicationColumn {
	return {
		...column,
		type: 'enum',
		value: (publication) => values(publication).join(', '),
		values,
		sortable: false
	};
}

export function titleColumn(options: Partial<PublicationColumn> = {}): PublicationColumn {
	return {
		id: 'title',
		label: 'Title',
		value: (publication) => publication.title,
		cardCell: true,
		...options
	};
}

export function venueColumn(options: Partial<PublicationColumn> = {}): PublicationColumn {
	return {
		id: 'venue',
		label: 'Venue',
		value: (publication) => publication.venue ?? '',
		text: (publication) => publication.venue ?? NOT_LISTED,
		...options
	};
}

export function yearColumn(options: Partial<PublicationColumn> = {}): PublicationColumn {
	return {
		id: 'year',
		label: 'Year',
		type: 'number',
		value: (publication) => publication.year,
		// A year is no amount: without a separator, and at the start like text.
		text: (publication) => String(publication.year),
		align: 'start',
		card: 'line',
		...options
	};
}

export function linksColumn(options: Partial<PublicationColumn> = {}): PublicationColumn {
	return multiValueColumn(
		{ id: 'links', label: 'Links', card: 'line', cardCell: true, ...options },
		(publication) => publication.links.map(({ platform }) => PUBLICATION_PLATFORM_LABELS[platform])
	);
}

/** How a publication relates to one event. */
export function typeColumn(
	eventId: EventId,
	options: Partial<PublicationColumn> = {}
): PublicationColumn {
	return {
		id: 'type',
		label: 'Type',
		type: 'enum',
		value: (publication) => {
			const event = publication.events.find((event) => event.eventId === eventId);
			return event ? EVENT_RELATION_LABELS[event.relation] : '';
		},
		...options
	};
}

/** How a publication relates to TIRA: to any of its events, or to TIRA itself. */
export function relationColumn(options: Partial<PublicationColumn> = {}): PublicationColumn {
	return multiValueColumn({ id: 'relation', label: 'Relation', ...options }, relationLabels);
}

/** The events of a publication that are in `events`, e.g. all events the page has loaded. */
export function eventsOf(
	publication: Publication,
	events: ReadonlyMap<EventId, TiraEvent>
): TiraEvent[] {
	return publication.events.flatMap(({ eventId }) => events.get(eventId) ?? []);
}

export function eventColumn(
	events: ReadonlyMap<EventId, TiraEvent>,
	options: Partial<PublicationColumn> = {}
): PublicationColumn {
	return multiValueColumn(
		{ id: 'event', label: 'Event', card: 'line', cardCell: true, ...options },
		(publication) => eventsOf(publication, events).map(shortName)
	);
}

export function seriesColumn(
	events: ReadonlyMap<EventId, TiraEvent>,
	options: Partial<PublicationColumn> = {}
): PublicationColumn {
	return multiValueColumn({ id: 'series', label: 'Series', ...options }, (publication) => [
		...new Set(eventsOf(publication, events).map(seriesName))
	]);
}
