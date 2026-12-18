/** How events are grouped, ordered and named. Pure functions without any UI. */
import type { EventLocation, TaskId, TiraEvent } from '#lib/data/model.ts';

/** Stands for the events that belong to no series. */
export const OTHER_SERIES = 'Other';

export interface EventSeries {
	readonly name: string;
	/** The conference that hosts the latest edition, e.g. `CLEF`. */
	readonly venue?: string;
	readonly editionCount: number;
	/** A series can have several events in one year. */
	readonly byYear: ReadonlyMap<number, readonly TiraEvent[]>;
}

export function seriesName(event: TiraEvent): string {
	return event.series ?? OTHER_SERIES;
}

/** The series with the most editions first. Events without a series are left out. */
export function groupBySeries(events: readonly TiraEvent[]): EventSeries[] {
	const groups = Map.groupBy(
		events.filter((event) => event.series !== undefined),
		seriesName
	);
	return [...groups]
		.map(([name, editions]) => ({
			name,
			venue: editions.reduce((latest, event) => (event.year > latest.year ? event : latest)).venue,
			editionCount: editions.length,
			byYear: Map.groupBy(editions, (event) => event.year)
		}))
		.sort((a, b) => b.editionCount - a.editionCount || a.name.localeCompare(b.name, 'en'));
}

/** Every year from the first to the last one, also those without an event. */
export function yearsOf(items: readonly { readonly year: number }[]): number[] {
	if (items.length === 0) return [];
	const years = items.map(({ year }) => year);
	// Not `Math.min(...years)`: there can be thousands of publications.
	const first = years.reduce((a, b) => Math.min(a, b));
	const last = years.reduce((a, b) => Math.max(a, b));
	return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** The latest year first; within a year, the series in the order of `groupBySeries`, then others. */
export function newestFirst(events: readonly TiraEvent[]): TiraEvent[] {
	const rank = new Map(groupBySeries(events).map(({ name }, index) => [name, index]));
	const rankOf = (event: TiraEvent) => rank.get(seriesName(event)) ?? rank.size;
	return events.toSorted(
		(a, b) => b.year - a.year || rankOf(a) - rankOf(b) || a.name.localeCompare(b.name, 'en')
	);
}

/** All editions of the event's series in order of time; only the event itself without a series. */
export function editionsOf(event: TiraEvent, events: readonly TiraEvent[]): TiraEvent[] {
	if (event.series === undefined) return [event];
	return events
		.filter(({ series }) => series === event.series)
		.sort((a, b) => a.year - b.year || a.name.localeCompare(b.name, 'en'));
}

export function eventOfTask(events: readonly TiraEvent[], taskId: TaskId): TiraEvent | undefined {
	return events.find((event) => event.taskIds.includes(taskId));
}

/** Short enough for a label, e.g. `PAN 2026` for `PAN @ CLEF 2026`. */
export function shortName(event: TiraEvent): string {
	return event.series === undefined ? event.name : `${event.series} ${event.year}`;
}

export function formatLocation({ city, country }: EventLocation): string {
	return `${city}, ${country}`;
}
