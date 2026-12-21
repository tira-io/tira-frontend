/** Names of the ways to reproduce a run (`ReproductionCommand.id`), as the run details show them. */
const COMMAND_LABELS: Readonly<Record<string, string>> = {
	'tira-run-export': 'Export the outputs with the TIRA client',
	'tira-run': 'Run with the TIRA client',
	python: 'Load in Python',
	docker: 'Run with Docker'
};

/** A heading for the command; unknown kinds are shown by their ID. */
export function commandLabel(id: string): string {
	return COMMAND_LABELS[id] ?? id;
}

/**
 * The top-level fields of an `ir_metadata` document as name and text, in their order, for an
 * overview above the raw text. Nested values are shown as JSON.
 */
export function metadataEntries(fields: Readonly<Record<string, unknown>>): [string, string][] {
	return Object.entries(fields).map(([name, value]) => [
		name,
		typeof value === 'string' ? value : JSON.stringify(value)
	]);
}
