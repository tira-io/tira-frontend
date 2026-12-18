/** Helpers for tests of charts drawn in a browser. */
// Tests draw figures at the sizes exports use.
export { printFigure } from './figure.ts';

/** The smallest text size a printed figure may use, in pt. */
export const MIN_PRINT_TEXT = 7;

/** The font size of every text of `svg`, in its own unit, as the browser resolves it. */
export function textSizes(svg: SVGSVGElement): { text: string; size: number }[] {
	return [...svg.querySelectorAll('text')].map((text) => ({
		text: text.textContent ?? '',
		size: Number.parseFloat(getComputedStyle(text).fontSize)
	}));
}
