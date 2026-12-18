/** Helpers for tests of charts drawn in a browser. */
import { PRINT_SIZES, type FigureSize, type PrintSize } from './figure.ts';

/** The smallest text size a printed figure may use, in pt. */
export const MIN_PRINT_TEXT = 7;

/** The figure size of an export at `size`, `aspect` times as high as wide. */
export function printFigure(size: PrintSize, aspect: number): FigureSize {
	const { width, font } = PRINT_SIZES[size];
	return { width, height: Math.round(width * aspect), font };
}

/** The font size of every text of `svg`, in its own unit, as the browser resolves it. */
export function textSizes(svg: SVGSVGElement): { text: string; size: number }[] {
	return [...svg.querySelectorAll('text')].map((text) => ({
		text: text.textContent ?? '',
		size: Number.parseFloat(getComputedStyle(text).fontSize)
	}));
}
