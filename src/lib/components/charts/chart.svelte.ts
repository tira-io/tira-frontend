/**
 * Chart.js as a Svelte attachment: `<canvas {@attach chart(() => config)}>`.
 *
 * The chart is created when the canvas mounts, updated in place when the config changes (no
 * rebuild, no flicker) and destroyed when it unmounts. Only the parts the app uses are registered,
 * so the bundle leaves the rest of Chart.js out.
 */
import {
	BarController,
	BarElement,
	CategoryScale,
	Chart,
	LinearScale,
	LineController,
	LineElement,
	PointElement,
	ScatterController,
	Tooltip,
	type ChartConfiguration,
	type ChartType
} from 'chart.js';
import type { Attachment } from 'svelte/attachments';
import { untrack } from 'svelte';

Chart.register(
	BarController,
	BarElement,
	CategoryScale,
	LinearScale,
	LineController,
	LineElement,
	PointElement,
	ScatterController,
	Tooltip
);

/** Chart text and lines follow the app's design tokens. */
export function themeDefaults(element: Element) {
	const style = getComputedStyle(element);
	const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
	return {
		text: token('--color-text', '#1a1c22'),
		muted: token('--color-text-muted', '#454953'),
		grid: token('--color-surface-mid', '#ecedf5'),
		surface: token('--color-surface-raised', '#ffffff'),
		font: getComputedStyle(document.body).fontFamily
	};
}

export function chart<T extends ChartType>(
	config: () => ChartConfiguration<T>
): Attachment<HTMLCanvasElement> {
	return (canvas) => {
		// Respect the user's motion preference for every chart.
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) Chart.defaults.animation = false;
		const instance = new Chart(canvas, untrack(config));

		$effect(() => {
			const next = config();
			instance.data = next.data;
			// Chart.js types the options it resolves more strictly than the ones it accepts.
			instance.options = (next.options ?? {}) as typeof instance.options;
			instance.update();
		});

		return () => instance.destroy();
	};
}
