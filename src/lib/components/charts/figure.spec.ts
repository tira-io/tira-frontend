import { describe, expect, it } from 'vitest';
import { crc32, fileName, toCsv } from './export.ts';
import { flowRows, markerPath, ticks, truncate, wrapText } from './figure.ts';

describe('ticks', () => {
	it('steps on round numbers up to the maximum', () => {
		expect(ticks(1)).toEqual({ values: [0, 0.2, 0.4, 0.6, 0.8, 1], decimals: 1 });
		expect(ticks(0.4)).toEqual({ values: [0, 0.1, 0.2, 0.3, 0.4], decimals: 1 });
		expect(ticks(0.2).values).toEqual([0, 0.05, 0.1, 0.15, 0.2]);
		expect(ticks(0.2).decimals).toBe(2);
	});

	it('has a single tick without a range', () => {
		expect(ticks(0)).toEqual({ values: [0], decimals: 0 });
	});
});

describe('flowRows', () => {
	it('wraps items that do not fit into the next row', () => {
		expect(flowRows([40, 40, 40], 100, 10)).toEqual({
			positions: [
				{ x: 0, row: 0 },
				{ x: 50, row: 0 },
				{ x: 0, row: 1 }
			],
			rows: 2
		});
		expect(flowRows([], 100, 10).rows).toBe(0);
	});
});

describe('markerPath', () => {
	it('draws closed shapes around the point', () => {
		expect(markerPath('square', 10, 10, 5)).toMatch(/^M.*Z$/);
		expect(markerPath('circle', 10, 10, 5)).toBe('M5,10a5,5 0 1,0 10,0a5,5 0 1,0 -10,0Z');
	});
});

describe('toCsv', () => {
	it('quotes fields that need it and leaves missing values empty', () => {
		expect(
			toCsv([
				['system', 'F1'],
				['a, "b"', 0.5],
				['c', undefined]
			])
		).toBe('system,F1\r\n"a, ""b""",0.5\r\nc,\r\n');
	});
});

describe('fileName', () => {
	it('keeps safe characters only', () => {
		expect(fileName(['Task 1', undefined, 'précision/recall'], 'svg')).toBe(
			'Task-1_precision-recall.svg'
		);
		expect(fileName([], 'pdf')).toBe('chart.pdf');
	});
});

describe('crc32', () => {
	it('matches the PNG checksum', () => {
		expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
	});
});

// Without a canvas (in tests), a character is 0.55 of the font size wide.
describe('wrapText', () => {
	it('breaks after separators', () => {
		expect(wrapText('intermediate processed_docs_judged', 85, 10)).toEqual([
			'intermediate',
			'processed_docs_',
			'judged'
		]);
		expect(wrapText('P@10', 70, 10)).toEqual(['P@10']);
	});

	it('gives up where a part is too wide or there are too many lines', () => {
		expect(wrapText('averyveryverylongname', 50, 10)).toBeUndefined();
		expect(wrapText('a_b_c_d', 6, 10, 3)).toBeUndefined();
	});
});

describe('truncate', () => {
	it('cuts the middle, so similar names stay apart', () => {
		expect(truncate('short', 100, 10)).toBe('short');
		expect(truncate('intermediate measure_number_11', 56, 10)).toBe('inte…er_11');
		expect(truncate('intermediate measure_number_12', 56, 10)).toBe('inte…er_12');
	});
});
