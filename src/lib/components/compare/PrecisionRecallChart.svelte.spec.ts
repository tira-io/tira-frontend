import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { MIN_PRINT_TEXT, printFigure, textSizes } from '#lib/components/charts/figure-testing.ts';
import { PRINT_SIZES, type PrintSize } from '#lib/components/charts/figure.ts';
import type { LeaderboardEntry } from '#lib/data/index.ts';
import type { PrecisionRecallPair } from '#lib/leaderboard/leaderboard.ts';
import PrecisionRecallChart from './PrecisionRecallChart.svelte';

const entry = (id: string, precision: number, recall: number): LeaderboardEntry => ({
	id,
	runId: id,
	team: { id, name: id },
	submission: 'software',
	review: 'unreviewed',
	published: true,
	blinded: false,
	ownedByViewer: false,
	scores: { P: precision, R: recall },
	links: {}
});

const pair: PrecisionRecallPair = {
	family: '',
	precision: { key: 'P', label: 'Precision', better: 'higher' },
	recall: { key: 'R', label: 'Recall', better: 'higher' }
};
const systems = [
	{ entry: entry('naverlabseurope', 0.62, 0.41), label: 'naverlabseurope', slot: 0 },
	{ entry: entry('tira-ir-starter', 0.35, 0.58), label: 'tira-ir-starter', slot: 1 }
];
const others = [
	{ entry: entry('a', 0.2, 0.3), label: 'a' },
	{ entry: entry('b', 0.5, 0.2), label: 'b' }
];

describe('PrecisionRecallChart.svelte', () => {
	it('sets no text of a printed figure smaller than the minimum', async () => {
		for (const print of Object.keys(PRINT_SIZES) as PrintSize[]) {
			const size = printFigure(print, 0.95);
			const screen = await render(PrecisionRecallChart, {
				props: { pair, systems, others, size }
			});
			const texts = textSizes(screen.container.querySelector('svg')!);
			// The names of the compared systems and the labels of the F1 curves are drawn.
			expect(texts.map((text) => text.text)).toEqual(
				expect.arrayContaining(['naverlabseurope', 'F1 = 0.5'])
			);
			expect(texts.filter((text) => text.size < MIN_PRINT_TEXT)).toEqual([]);
			await screen.unmount();
		}
	});
});
