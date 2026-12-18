/**
 * Saving a chart as a file: the figure as SVG, PDF (both vector) or PNG (300 dpi), and its data as
 * CSV. Exports draw the chart again off screen at a print size, without the interactive layer.
 */
import { flushSync, mount, unmount, type Component } from 'svelte';
import type { jsPDF } from 'jspdf';
import boldFontUrl from '../../assets/fonts/arimo/Arimo-Bold.ttf?url';
import regularFontUrl from '../../assets/fonts/arimo/Arimo-Regular.ttf?url';
import { PAPER } from './figure.ts';

export type ExportFormat = 'svg' | 'pdf' | 'png' | 'csv';

/** Raster exports are at print resolution. */
export const PNG_DPI = 300;

/**
 * Draws `component` with `props` into an element outside the viewport and hands over its SVG.
 * Call `destroy` when done.
 */
export function renderOffscreen<Props extends Record<string, unknown>>(
	component: Component<Props>,
	props: Props
): { svg: SVGSVGElement; destroy: () => void } {
	const target = document.createElement('div');
	target.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
	document.body.append(target);
	const instance = mount(component, { target, props });
	flushSync();
	const svg = target.querySelector('svg');
	const destroy = () => {
		void unmount(instance);
		target.remove();
	};
	if (!svg) {
		destroy();
		throw new Error('The chart did not render an SVG.');
	}
	return { svg, destroy };
}

/** A standalone SVG document of `svg`, `width` × `height` in `unit` (pt for print, px for PNG). */
export function serializeSvg(
	svg: SVGSVGElement,
	width: number,
	height: number,
	unit: 'pt' | 'px' = 'pt'
): string {
	const copy = svg.cloneNode(true) as SVGSVGElement;
	copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	copy.setAttribute('width', `${width}${unit}`);
	copy.setAttribute('height', `${height}${unit}`);
	copy.removeAttribute('class');
	copy.removeAttribute('aria-hidden');
	const markup = new XMLSerializer()
		.serializeToString(copy)
		// Svelte's anchors are of no use in a file.
		.replace(/<!--[^]*?-->/g, '');
	return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}\n`;
}

/** The figure as PNG at `dpi`, with the resolution in the file so documents place it at size. */
export async function toPng(
	svg: SVGSVGElement,
	widthPt: number,
	heightPt: number,
	dpi = PNG_DPI
): Promise<Blob> {
	const scale = dpi / 72;
	const width = Math.round(widthPt * scale);
	const height = Math.round(heightPt * scale);
	const url = URL.createObjectURL(
		new Blob([serializeSvg(svg, width, height, 'px')], { type: 'image/svg+xml' })
	);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('No canvas to draw the PNG on.');
		context.fillStyle = PAPER;
		context.fillRect(0, 0, width, height);
		context.drawImage(image, 0, 0, width, height);
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
		if (!blob) throw new Error('The PNG could not be encoded.');
		return withDpi(blob, dpi);
	} finally {
		URL.revokeObjectURL(url);
	}
}

/**
 * The font of PDF exports: Arimo (SIL Open Font License), which has the metrics of Helvetica and
 * Arial, so text keeps the widths the chart was laid out with. It is embedded, as publishers
 * require of every font in a submitted paper; the standard PDF fonts such as Helvetica are not.
 */
export const PDF_FONT = 'Arimo';
const PDF_FONT_FILES = { normal: regularFontUrl, bold: boldFontUrl } as const;
type PdfFontStyle = keyof typeof PDF_FONT_FILES;

/** The font files as binary strings, as jsPDF takes them; loaded on the first PDF export only. */
let pdfFontData: Promise<Record<PdfFontStyle, string>> | undefined;

function loadPdfFont(): Promise<Record<PdfFontStyle, string>> {
	pdfFontData ??= Promise.all(
		Object.entries(PDF_FONT_FILES).map(async ([style, url]) => {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`The font ${url} could not be loaded: ${response.status}.`);
			return [style, binaryString(new Uint8Array(await response.arrayBuffer()))] as const;
		})
	).then(
		(entries) => Object.fromEntries(entries) as Record<PdfFontStyle, string>,
		(reason: unknown) => {
			// The next export tries again.
			pdfFontData = undefined;
			throw reason;
		}
	);
	return pdfFontData;
}

function binaryString(bytes: Uint8Array): string {
	let text = '';
	// In chunks: spreading all bytes at once into the call would overflow the stack.
	for (let start = 0; start < bytes.length; start += 0x8000)
		text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
	return text;
}

async function embedPdfFont(pdf: jsPDF) {
	const data = await loadPdfFont();
	for (const style of Object.keys(PDF_FONT_FILES) as PdfFontStyle[]) {
		const file = `${PDF_FONT}-${style}.ttf`;
		pdf.addFileToVFS(file, data[style]);
		pdf.addFont(file, PDF_FONT, style);
	}
	pdf.setFont(PDF_FONT, 'normal');
}

/**
 * The figure as vector PDF with its font embedded (as a subset of the glyphs it uses). The PDF
 * libraries and the font load on the first export only.
 */
export async function toPdf(svg: SVGSVGElement, widthPt: number, heightPt: number): Promise<Blob> {
	const [{ jsPDF }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
	const pdf = new jsPDF({
		unit: 'pt',
		format: [widthPt, heightPt],
		orientation: widthPt >= heightPt ? 'landscape' : 'portrait',
		compress: true,
		// Otherwise the PDF lists all standard fonts, none of them embedded.
		putOnlyUsedFonts: true
	});
	pdf.setProperties({ creator: 'TIRA' });
	await embedPdfFont(pdf);
	// svg2pdf sets text in the first font of `font-family` that jsPDF has.
	const copy = svg.cloneNode(true) as SVGSVGElement;
	for (const element of [copy, ...copy.querySelectorAll('[font-family]')])
		element.setAttribute('font-family', PDF_FONT);
	await pdf.svg(copy, { x: 0, y: 0, width: widthPt, height: heightPt });
	return pdf.output('blob');
}

/** A field of a CSV row; `undefined` is an empty field. */
export type CsvCell = string | number | boolean | undefined;

/** RFC 4180 CSV: fields with commas, quotes or line breaks quoted; empty for missing values. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
	const field = (value: CsvCell) => {
		const text = value === undefined ? '' : String(value);
		return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
	};
	return rows.map((row) => row.map(field).join(',')).join('\r\n') + '\r\n';
}

/** A file name from parts: lower case, safe characters, joined by `_`. */
export function fileName(parts: readonly (string | undefined)[], extension: string): string {
	const slug = parts
		.filter((part): part is string => Boolean(part))
		.map((part) =>
			part
				// NFKD splits accents off their letters; the next line drops them (U+0300 to U+036F).
				.normalize('NFKD')
				.replace(/[̀-ͯ]/g, '')
				.replace(/[^\w.-]+/g, '-')
				.replace(/^-+|-+$/g, '')
		)
		.filter(Boolean)
		.join('_');
	return `${slug || 'chart'}.${extension}`;
}

export function download(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Adds a pHYs chunk to a PNG, so it opens at `dpi` instead of the default 72 or 96. */
async function withDpi(png: Blob, dpi: number): Promise<Blob> {
	const bytes = new Uint8Array(await png.arrayBuffer());
	// The signature (8 bytes) and the IHDR chunk (4 length + 4 type + 13 data + 4 CRC) come first.
	const afterHeader = 8 + 25;
	const perMeter = Math.round(dpi / 0.0254);
	const chunk = new Uint8Array(21);
	const view = new DataView(chunk.buffer);
	view.setUint32(0, 9);
	chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
	view.setUint32(8, perMeter);
	view.setUint32(12, perMeter);
	chunk[16] = 1; // unit: meter
	view.setUint32(17, crc32(chunk.subarray(4, 17)));
	return new Blob([bytes.subarray(0, afterHeader), chunk, bytes.subarray(afterHeader)], {
		type: 'image/png'
	});
}

let crcTable: Uint32Array | undefined;

export function crc32(data: Uint8Array): number {
	crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		return c >>> 0;
	});
	let crc = 0xffffffff;
	for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}
