/**
 * The look of charts as figures for a paper: black ink on white, Helvetica, thin strokes, axis lines
 * on the left and bottom only, outward ticks. Every length derives from the font size, so the same
 * chart works on screen (in px, see `screenFont`) and as a printed figure (in pt, see `PRINT_SIZES`).
 *
 * A figure sets text in two sizes only: its font size for tick labels, axis titles and the legend,
 * and `annotationSize` for what is written into the plot (values on bars, names next to points,
 * labels of reference curves).
 */

import { abbreviateMiddle } from '#lib/abbreviate.ts';

/** Helvetica in print (PDF has it built in), Arial on screens that lack it: the same metrics. */
export const FIGURE_FONT = 'Helvetica, Arial, sans-serif';
export const INK = '#000000';
export const INK_MUTED = '#505050';
export const GRID = '#d4d4d4';
export const PAPER = '#ffffff';

/** Lengths of a figure in its own unit, all relative to its font size `f`. */
export function strokes(f: number) {
	return {
		axis: f * 0.09,
		tick: f * 0.38,
		outline: f * 0.06,
		grid: f * 0.06
	};
}

/** The smaller of the two text sizes of a figure with font size `f`. */
export const annotationSize = (f: number) => f * 0.85;

/** Charts on screen in a frame narrower than this, in px, get a smaller font and height. */
export const NARROW_FRAME_PX = 560;

/** The font size of a chart on screen in px: the size of table text, a step smaller when narrow. */
export const screenFont = (frameWidth: number) => (frameWidth < NARROW_FRAME_PX ? 12 : 13);

/**
 * Widths of a printed figure: one or both columns of a two-column paper, in pt (72 per inch). Text
 * is at 9 pt, the size of captions in ACM and LNCS papers, at either width: figures of both widths
 * stand in the same paper. Annotations then are at 7.65 pt, above the usual minimum of 7 pt.
 */
export const PRINT_SIZES = {
	single: { label: 'Single column', detail: '3.5 in', width: 252, font: 9 },
	double: { label: 'Double column', detail: '7 in', width: 504, font: 9 }
} as const;
export type PrintSize = keyof typeof PRINT_SIZES;

/** The size a chart is drawn at: width and height in its unit, and the font size in the same unit. */
export interface FigureSize {
	width: number;
	height: number;
	font: number;
}

/** The figure size of an export at `size`, `aspect` times as high as wide. */
export function printFigure(size: PrintSize, aspect: number): FigureSize {
	const { width, font } = PRINT_SIZES[size];
	return { width, height: Math.round(width * aspect), font };
}

let context: CanvasRenderingContext2D | null | undefined;

/** The width of `text` in the figure font; an estimate where no canvas is around (tests, SSR). */
export function textWidth(text: string, size: number, weight: 400 | 700 = 400): number {
	if (context === undefined)
		context =
			typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
	if (!context) return text.length * size * 0.55;
	context.font = `${weight} ${size}px ${FIGURE_FONT}`;
	return context.measureText(text).width;
}

/** The y of the baseline that centers a line of text of `size` on `y`. */
export const middle = (y: number, size: number) => y + size * 0.35;

/**
 * Ticks from 0 to `max` on a step of 0.05, 0.1, 0.2, 0.25 or 0.5 (times a power of ten), about
 * `count` of them.
 */
export function ticks(max: number, count = 5): { values: number[]; decimals: number } {
	if (!(max > 0)) return { values: [0], decimals: 0 };
	const raw = max / count;
	const power = 10 ** Math.floor(Math.log10(raw));
	const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= raw) ?? 10) * power;
	const values: number[] = [];
	for (let index = 0; index * step <= max + step * 1e-9; index++)
		values.push(Number((index * step).toPrecision(12)));
	const decimals = Math.max(
		0,
		Math.ceil(-Math.log10(step) - 1e-9) + (step / power === 2.5 ? 1 : 0)
	);
	return { values, decimals };
}

/** Lays out legend items left to right and wraps them into rows no wider than `maxWidth`. */
export function flowRows(widths: readonly number[], maxWidth: number, gap: number) {
	const positions: { x: number; row: number }[] = [];
	let x = 0;
	let row = 0;
	for (const width of widths) {
		if (x > 0 && x + width > maxWidth) {
			x = 0;
			row++;
		}
		positions.push({ x, row });
		x += width + gap;
	}
	return { positions, rows: widths.length === 0 ? 0 : row + 1 };
}

/** Like `flowRows`, with each row centered in `maxWidth`. */
export function centeredRows(widths: readonly number[], maxWidth: number, gap: number) {
	const flow = flowRows(widths, maxWidth, gap);
	const rowWidths: number[] = [];
	flow.positions.forEach(({ x, row }, index) => (rowWidths[row] = x + widths[index]));
	return {
		positions: flow.positions.map(({ x, row }) => ({
			x: x + Math.max(0, (maxWidth - rowWidths[row]) / 2),
			row
		})),
		rows: flow.rows
	};
}

export type MarkerShape = 'circle' | 'square' | 'triangle' | 'triangle-down' | 'diamond';

/** A marker centered on `x`, `y` as a path, so every shape exports alike; `r` is its half size. */
export function markerPath(shape: MarkerShape, x: number, y: number, r: number): string {
	switch (shape) {
		case 'square': {
			const s = r * 0.9;
			return `M${x - s},${y - s}h${2 * s}v${2 * s}h${-2 * s}Z`;
		}
		case 'triangle': {
			const s = r * 1.2;
			return `M${x},${y - s}L${x + s * 0.94},${y + s * 0.7}L${x - s * 0.94},${y + s * 0.7}Z`;
		}
		case 'triangle-down': {
			const s = r * 1.2;
			return `M${x},${y + s}L${x + s * 0.94},${y - s * 0.7}L${x - s * 0.94},${y - s * 0.7}Z`;
		}
		case 'diamond': {
			const s = r * 1.2;
			return `M${x},${y - s}L${x + s},${y}L${x},${y + s}L${x - s},${y}Z`;
		}
		default:
			return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
	}
}

/**
 * `text` broken into lines no wider than `maxWidth`, after separators (`_`, `-`, `/`, spaces), or
 * `undefined` where it does not fit into `maxLines`.
 */
export function wrapText(
	text: string,
	maxWidth: number,
	size: number,
	maxLines = 3
): string[] | undefined {
	const lines: string[] = [];
	let line = '';
	for (const token of text.split(/(?<=[-_/\s])/)) {
		if (line && textWidth((line + token).trimEnd(), size) > maxWidth) {
			lines.push(line.trimEnd());
			line = token.trimStart();
		} else line += token;
	}
	if (line) lines.push(line.trimEnd());
	const fits = lines.every((l) => textWidth(l, size) <= maxWidth);
	return fits && lines.length <= maxLines ? lines : undefined;
}

/** `text` shortened in the middle (see `abbreviate.ts`) to be at most `maxWidth` wide. */
export function truncate(text: string, maxWidth: number, size: number): string {
	if (textWidth(text, size) <= maxWidth) return text;
	let length = text.length - 1;
	while (length > 1 && textWidth(abbreviateMiddle(text, length), size) > maxWidth) length--;
	return abbreviateMiddle(text, length);
}
