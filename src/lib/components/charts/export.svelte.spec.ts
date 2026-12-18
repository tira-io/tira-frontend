import { afterEach, describe, expect, it } from 'vitest';
import { PDF_FONT, toPdf } from './export.ts';
import { FIGURE_FONT } from './figure.ts';

const NS = 'http://www.w3.org/2000/svg';

/** A figure as the charts draw it: the font family on the root, text in two weights. */
function figure(): SVGSVGElement {
	const svg = document.createElementNS(NS, 'svg');
	svg.setAttribute('width', '200');
	svg.setAttribute('height', '100');
	svg.setAttribute('font-family', FIGURE_FONT);
	svg.setAttribute('font-size', '9');
	for (const [weight, y] of [
		['400', 30],
		['700', 60]
	] as const) {
		const text = document.createElementNS(NS, 'text');
		text.setAttribute('x', '10');
		text.setAttribute('y', String(y));
		text.setAttribute('font-weight', weight);
		text.textContent = 'nDCG@10 · tira-ir-starter';
		svg.append(text);
	}
	document.body.append(svg);
	return svg;
}

afterEach(() => document.body.replaceChildren());

describe('toPdf', () => {
	it('embeds every font it uses, and no other', async () => {
		const svg = figure();
		const pdf = new TextDecoder('latin1').decode(await (await toPdf(svg, 200, 100)).arrayBuffer());

		// No standard font: every font of the PDF is ours.
		const names = [...pdf.matchAll(/\/BaseFont\s*\/([^\s/<>[\]]+)/g)].map((match) => match[1]);
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) expect(name).toBe(PDF_FONT);
		// Both weights, each a TrueType font with its font file (FontFile2) in the PDF.
		const fonts = pdf.match(/\/Subtype\s*\/CIDFontType2/g)?.length;
		expect(fonts).toBe(2);
		expect(pdf.match(/\/FontFile2/g)?.length).toBe(fonts);

		// The figure on screen keeps its font.
		expect(svg.getAttribute('font-family')).toBe(FIGURE_FONT);
	});
});
