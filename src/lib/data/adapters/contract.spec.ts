/**
 * Checks that every endpoint an adapter calls exists in its API specification, so a renamed or
 * removed endpoint shows up here when a specification is updated.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEGACY_ENDPOINTS } from './legacy/legacy-data-source.ts';
import { V1_ENDPOINTS } from './v1/v1-data-source.ts';

function specPaths(fileName: string): Set<string> {
	const spec = readFileSync(new URL(`../../../../${fileName}`, import.meta.url), 'utf8');
	// Path items are the two-space indented keys below `paths:`.
	const paths = spec.slice(spec.indexOf('\npaths:\n'), spec.indexOf('\ncomponents:\n'));
	return new Set([...paths.matchAll(/^ {2}(\/\S*):$/gm)].map((match) => match[1]));
}

describe.each([
	['current_tira_frontend_specification.yml', LEGACY_ENDPOINTS],
	['new_merged_tira_specification.yml', V1_ENDPOINTS]
])('%s', (fileName, endpoints) => {
	const paths = specPaths(fileName);

	it.each(Object.entries(endpoints))('defines %s (%s)', (_, path) => {
		expect(paths).toContain(path);
	});
});
