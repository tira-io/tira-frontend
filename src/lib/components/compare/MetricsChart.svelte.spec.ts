import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
import MetricsChart from './MetricsChart.svelte';

const entry = (id: string, scores: Record<string, number>): LeaderboardEntry => ({
	id,
	runId: id,
	team: { id, name: id },
	submission: 'software',
	review: 'unreviewed',
	published: true,
	blinded: false,
	ownedByViewer: false,
	scores,
	links: {}
});

// Scores between 0 and 1 next to counts, and names longer than their group is wide.
const measures: Measure[] = [
	{ key: 'P@10', label: 'P@10', better: 'higher' },
	{ key: 'RR', label: 'RR', better: 'higher' },
	{
		key: 'docs',
		label: 'intermediate processed_docs_judged',
		better: 'higher'
	},
	{ key: 'judged', label: 'intermediate processed_judged', better: 'higher' },
	{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' }
];
const systems = [
	{
		entry: entry('naverlabseurope', {
			'P@10': 0.1,
			RR: 0.556,
			docs: 3,
			judged: 0,
			'nDCG@10': 0.667
		}),
		label: 'naverlabseurope',
		slot: 0
	},
	{
		entry: entry('tira-ir-starter', { 'P@10': 0.033, RR: 0.167, 'nDCG@10': 0.21 }),
		label: 'tira-ir-starter',
		slot: 1
	}
];

type Box = { left: number; right: number; top: number; bottom: number };
const overlap = (a: Box, b: Box) =>
	a.left < b.right - 0.5 &&
	b.left < a.right - 0.5 &&
	a.top < b.bottom - 0.5 &&
	b.top < a.bottom - 0.5;

describe('MetricsChart.svelte', () => {
	for (const size of [
		undefined,
		{ width: 252, height: 189, font: 8 },
		{ width: 504, height: 252, font: 9 }
	]) {
		it(`draws every value within the axis and no names over each other (${size?.width ?? 'screen'})`, async () => {
			const screen = await render(MetricsChart, { props: { measures, systems, size } });
			const svg = screen.container.querySelector('svg')!;
			expect(svg).not.toBeNull();

			// The axis reaches beyond the count of 3; its top tick is at least 3.
			const ticks = [...svg.querySelectorAll('text[text-anchor="end"]')]
				.map((text) => Number(text.textContent))
				.filter(Number.isFinite);
			expect(Math.max(...ticks)).toBeGreaterThanOrEqual(3);

			// Each bar is as tall as its value says, relative to the bar of 3.
			const bars = [...svg.querySelectorAll('rect[stroke="#000000"]')].filter(
				(rect) => Number(rect.getAttribute('height')) > 0 && rect.closest('g') === null
			);
			const heights = bars.map((rect) => Number(rect.getAttribute('height')));
			const tallest = Math.max(...heights);
			expect(heights.filter((h) => Math.abs(h / tallest - 0.667 / 3) < 0.01)).toHaveLength(1);

			// No two texts overlap. Turned names are slanted, so their boxes do; they keep apart by
			// the distance between their parallel baselines instead.
			const elements = [...svg.querySelectorAll('text')];
			const turned = elements.filter((text) =>
				/rotate\(-(?!90 )\d/.test(text.getAttribute('transform') ?? '')
			);
			const upright = elements.filter((text) => !turned.includes(text));
			const texts = upright.map((text) => text.getBoundingClientRect());
			const clashes: string[] = [];
			for (let a = 0; a < texts.length; a++)
				for (let b = a + 1; b < texts.length; b++)
					if (overlap(texts[a], texts[b]))
						clashes.push(`${upright[a].textContent} / ${upright[b].textContent}`);
			expect(clashes).toEqual([]);
			const font = Number(svg.getAttribute('font-size'));
			const anchors = turned.map((text) => Number(text.getAttribute('x')));
			const angle = Number(
				/rotate\(-([\d.]+)/.exec(turned[0]?.getAttribute('transform') ?? '')?.[1] ?? 0
			);
			for (let index = 1; index < anchors.length; index++)
				expect(
					(anchors[index] - anchors[index - 1]) * Math.sin((angle * Math.PI) / 180)
				).toBeGreaterThanOrEqual(font);

			// Nothing leaves the figure.
			const frame = svg.getBoundingClientRect();
			for (const box of texts) {
				expect(box.left).toBeGreaterThanOrEqual(frame.left - 0.5);
				expect(box.right).toBeLessThanOrEqual(frame.right + 0.5);
			}
		});
	}
});
