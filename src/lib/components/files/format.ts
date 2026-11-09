const UNITS = ['KB', 'MB', 'GB', 'TB'];

/** `40.6 KB (40,649 bytes)`; small sizes as `512 bytes`. Decimal units, like file managers. */
export function formatBytes(bytes: number): string {
	const exact = `${bytes.toLocaleString('en')} ${bytes === 1 ? 'byte' : 'bytes'}`;
	if (bytes < 1000) return exact;
	let value = bytes / 1000;
	let unit = 0;
	while (value >= 1000 && unit < UNITS.length - 1) {
		value /= 1000;
		unit++;
	}
	const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
	return `${rounded.toLocaleString('en')} ${UNITS[unit]} (${exact})`;
}
