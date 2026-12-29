/**
 * The TIREx catalog of IR components: `context.tirex_components` of `GET /api/tirex-components` (E68)
 * is the YAML catalog of the backend (`tira_app/res/tirex-components.yml`), one entry per section,
 * nested by `components`:
 *
 * ```json
 * [{ "identifier": "retrieval", "display_name": "Retrieval", "links": [{ "display_name": "…", "href": "https://…" }],
 *    "components": [{ "identifier": "bm25", "display_name": "BM25", "component_type": ["TIREx"],
 *      "focus_type": ["Precision"], "tirex_submission_id": "ir-benchmarks/tira-ir-starter/BM25 (tira-ir-starter-pyterrier)",
 *      "links": [{ "display_name": "Submission in TIREx", "href": "/submissions/…" }] }] }]
 * ```
 *
 * Identifiers are only unique among siblings, so a component's ID is its path (`retrieval/bm25`).
 * Links that are paths of the old frontend (`/submissions/…`) are dropped: the submission is kept as
 * `tirexSubmissionId`.
 */
import type { IrComponent } from '../../model.ts';
import { isRecord, JsonObject, readArray } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';

/** Deeper nesting than this is treated as a broken catalog rather than followed. */
const MAX_DEPTH = 16;

export function toLegacyIrComponents(value: unknown, path: string): IrComponent[] {
	const sections = readArray(value, path, (item) => item);
	return skipInvalid(
		sections,
		(item, itemPath) => legacyComponent(item, itemPath, undefined, undefined, 0),
		path
	);
}

function legacyComponent(
	value: unknown,
	path: string,
	parentId: string | undefined,
	section: string | undefined,
	depth: number
): IrComponent {
	const json = JsonObject.from(value, path);
	const identifier = json.nonEmptyString('identifier');
	const id = parentId === undefined ? identifier : `${parentId}/${identifier}`;
	const type = section ?? identifier;
	const children =
		depth < MAX_DEPTH && json.has('components')
			? skipInvalid(
					json.array('components', (item) => item),
					(item, itemPath) => legacyComponent(item, itemPath, id, type, depth + 1),
					`${path}.components`
				)
			: [];
	return {
		id,
		name: json.optionalNonEmptyString('display_name') ?? identifier,
		type,
		tags: stringList(json.raw('component_type')),
		focus: stringList(json.raw('focus_type')),
		description: json.optionalNonEmptyString('description'),
		tirexSubmissionId: json.optionalNonEmptyString('tirex_submission_id'),
		irDatasetsId: json.optionalNonEmptyString('ir_datasets_id'),
		links: links(json.raw('links')),
		children
	};
}

/** A list of non-empty strings; anything else in it is dropped. A single string counts as one. */
function stringList(value: unknown): string[] {
	const items = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
	return items.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

/** Links with a label and an absolute http(s) URL; others (e.g. `/submissions/…`) are dropped. */
function links(value: unknown): IrComponent['links'] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((link) => {
		if (!isRecord(link)) return [];
		const { href, display_name: name } = link;
		const url = typeof href === 'string' ? httpUrlOrUndefined(href) : undefined;
		const label = typeof name === 'string' ? name.trim() : '';
		return url ? [{ label: label || url, url }] : [];
	});
}
