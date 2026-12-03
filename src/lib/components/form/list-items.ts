/** The items of a `ListField`: what pasted text becomes, adding without duplicates, suggestions. */
import { normalize } from '../table/filtering.ts';

/** A value the field offers, with an optional short explanation, e.g. a format and what it is. */
export type ListSuggestion = { readonly value: string; readonly detail?: string };

/**
 * Splits pasted or typed text into items, e.g. a list copied from a spreadsheet or a mail.
 * Items in the fields that use this (team names, format names, measures) never hold spaces.
 */
export function splitItems(text: string): string[] {
	return text
		.split(/[\s,;]+/)
		.map((item) => item.trim())
		.filter(Boolean);
}

/** `values` with `items` appended, leaving out blanks and items already there. */
export function addItems(values: readonly string[], items: readonly string[]): string[] {
	const result = [...values];
	for (const raw of items) {
		const item = raw.trim();
		if (item && !result.includes(item)) result.push(item);
	}
	return result;
}

/** A typed item in the spelling of the suggestion it matches, ignoring case: `ndcg@10` → `nDCG@10`. */
export function canonicalItem(item: string, suggestions: readonly ListSuggestion[]): string {
	const needle = item.trim().toLowerCase();
	return suggestions.find(({ value }) => value.toLowerCase() === needle)?.value ?? item.trim();
}

/**
 * The suggestions to offer for a query: those not chosen yet that match it, ignoring case and
 * accents. Values starting with the query come first, then values containing it, then
 * suggestions whose explanation contains it.
 */
export function matchingSuggestions(
	suggestions: readonly ListSuggestion[],
	chosen: readonly string[],
	query: string,
	limit = 8
): ListSuggestion[] {
	const needle = normalize(query.trim());
	const unchosen = suggestions.filter(({ value }) => !chosen.includes(value));
	if (!needle) return unchosen.slice(0, limit);
	const valueStarts: ListSuggestion[] = [];
	const valueContains: ListSuggestion[] = [];
	const detailContains: ListSuggestion[] = [];
	for (const suggestion of unchosen) {
		const value = normalize(suggestion.value);
		if (value.startsWith(needle)) valueStarts.push(suggestion);
		else if (value.includes(needle)) valueContains.push(suggestion);
		else if (normalize(suggestion.detail ?? '').includes(needle)) detailContains.push(suggestion);
	}
	return [...valueStarts, ...valueContains, ...detailContains].slice(0, limit);
}
