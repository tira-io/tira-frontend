/**
 * An ID derived from a name, as TIRA builds the IDs of new tasks and datasets:
 * `"Touché: Image Retrieval 2025"` becomes `touche-image-retrieval-2025`.
 */
export function slugify(name: string): string {
	return name
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '') // The accents that NFKD splits off.
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
