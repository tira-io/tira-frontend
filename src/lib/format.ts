import type { DateRange } from '#lib/data/model.ts';

/**
 * A count with spaces between groups of three digits: `1 123`, `48 563`. The space does not break,
 * so a number never wraps across two lines.
 */
export function formatCount(value: number): string {
	return value.toLocaleString('en').replaceAll(',', ' ');
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** A date and time in the viewer's time zone, e.g. `Mar 4, 2025, 2:05 PM`; the input as is if it is no date. */
export function formatDateTime(iso: string): string {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? iso : DATE_TIME_FORMAT.format(date);
}

const DAY_FORMAT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

/** Calendar days (`YYYY-MM-DD`) as a range: `Sep 21–24, 2026`, `Sep 28 – Oct 2, 2026`. */
export function formatDayRange({ start, end }: DateRange): string {
	const text = DAY_FORMAT.formatRange(new Date(start), new Date(end));
	// The separator is set in thin spaces; between two days of one month it needs none.
	return text.replace(/\s–\s/, ' – ').replace(/(\d) – (\d+, )/, '$1–$2');
}

/** The units of `formatDuration`, largest first, with their length in seconds. */
const DURATION_UNITS: readonly (readonly [unit: string, seconds: number])[] = [
	['d', 86_400],
	['h', 3_600],
	['min', 60],
	['s', 1]
];

/** A duration in its two largest units, e.g. `3 d 4 h`, `2 h 5 min`, `45 s`. */
export function formatDuration(seconds: number): string {
	let rest = Math.max(0, Math.round(seconds));
	const parts: string[] = [];
	for (const [unit, unitSeconds] of DURATION_UNITS) {
		const amount = Math.floor(rest / unitSeconds);
		rest -= amount * unitSeconds;
		if (amount > 0 || (parts.length > 0 && parts.length < 2)) parts.push(`${amount} ${unit}`);
		if (parts.length === 2) break;
	}
	return parts.length > 0 ? parts.join(' ') : '0 s';
}
