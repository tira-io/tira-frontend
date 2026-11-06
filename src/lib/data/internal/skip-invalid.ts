import { DataSourceError } from '../errors.ts';

/**
 * Converts each item of an API list and leaves out the ones that do not match the specification
 * (e.g. a dataset without ID), with a console warning. One broken record should not hide the rest
 * of a list. Detail requests stay strict, and so do data files, which are written by hand.
 */
export function skipInvalid<T, R>(
	items: readonly T[],
	convert: (item: T, path: string) => R,
	label: string
): R[] {
	const valid: R[] = [];
	items.forEach((item, index) => {
		try {
			valid.push(convert(item, `${label}[${index}]`));
		} catch (error) {
			if (!(error instanceof DataSourceError && error.kind === 'invalid-response')) throw error;
			console.warn(`${error.message} - skipped this record`);
		}
	});
	return valid;
}
