/**
 * Cursor pagination of the v1 API (`V1Cursor`, `V1Limit`, `V1PaginationEmpty`).
 *
 * The response is a plain array without a "next" link, and the cursor is *inclusive*: it is the ID
 * of the first item to return. So each page asks for one item more than it keeps; the extra item's
 * ID is the cursor of the next page. A page with fewer items is the last one; 204 means empty.
 *
 * The backend does not implement pagination yet and returns everything at once. A page larger than
 * requested is therefore taken as the complete list.
 */
import { DataSourceError } from '../../errors.ts';

export const DEFAULT_PAGE_SIZE = 100;

export type FetchPage<T> = (page: { cursor?: string; limit: number }) => Promise<T[]>;

export async function fetchAllPages<T>(
	fetchPage: FetchPage<T>,
	idOf: (item: T) => string,
	pageSize = DEFAULT_PAGE_SIZE
): Promise<T[]> {
	const items: T[] = [];
	const seenCursors = new Set<string>();
	let cursor: string | undefined;

	for (;;) {
		const page = await fetchPage({ cursor, limit: pageSize + 1 });
		if (page.length !== pageSize + 1) {
			items.push(...page);
			return items;
		}

		items.push(...page.slice(0, pageSize));
		cursor = idOf(page[pageSize]);
		if (seenCursors.has(cursor)) {
			throw new DataSourceError(
				'invalid-response',
				`Pagination does not advance: cursor "${cursor}" was returned twice`
			);
		}
		seenCursors.add(cursor);
	}
}
