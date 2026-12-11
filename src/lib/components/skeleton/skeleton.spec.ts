import { describe, expect, it, vi } from 'vitest';
import {
	rememberCount,
	rememberedCount,
	rememberedLayout,
	rememberLayout,
	varyingWidth
} from './skeleton.ts';

describe('varyingWidth', () => {
	it('stays in range and is the same for the same seed', () => {
		const widths = Array.from({ length: 50 }, (_, seed) => parseInt(varyingWidth(seed, 35, 85)));

		expect(Math.min(...widths)).toBeGreaterThanOrEqual(35);
		expect(Math.max(...widths)).toBeLessThanOrEqual(85);
		expect(varyingWidth(7, 35, 85)).toBe(varyingWidth(7, 35, 85));
	});

	it('varies between neighbouring seeds', () => {
		const widths = new Set(Array.from({ length: 12 }, (_, seed) => varyingWidth(seed, 35, 85)));
		expect(widths.size).toBeGreaterThan(6);
	});

	it('uses the given unit', () => {
		expect(varyingWidth(1, 2, 4, 'ch')).toMatch(/^[2-4]ch$/);
	});
});

describe('rememberedCount', () => {
	it('falls back without storage (server rendering)', () => {
		expect(rememberedCount('featured', 6)).toBe(6);
	});

	it('returns what was remembered, capped at the maximum', () => {
		const store = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => store.set(key, value)
		});
		rememberCount('featured', 9);
		expect(rememberedCount('featured', 6)).toBe(9);
		rememberCount('featured', 0);
		expect(rememberedCount('featured', 6)).toBe(0);
		rememberCount('featured', 500);
		expect(rememberedCount('featured', 6, 50)).toBe(50);
		vi.unstubAllGlobals();
	});
});

describe('rememberedLayout', () => {
	it('is undefined without storage (server rendering)', () => {
		expect(rememberedLayout('tasks')).toBeUndefined();
	});

	it('returns the remembered widths and ignores what it cannot use', () => {
		const store = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => store.set(key, value)
		});
		rememberLayout('tasks', { width: 1278, columns: [0.6, 0.25, 0.15] });
		expect(rememberedLayout('tasks')).toEqual({ width: 1278, columns: [0.6, 0.25, 0.15] });

		store.set('tira:layout:broken', '{"width": 1278, "columns": [2]}');
		expect(rememberedLayout('broken')).toBeUndefined();
		store.set('tira:layout:garbage', 'not json');
		expect(rememberedLayout('garbage')).toBeUndefined();
		vi.unstubAllGlobals();
	});
});
