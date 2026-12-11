import { describe, expect, it } from 'vitest';
import { chartQuery, embedSnippet, escapeHtml } from './embed.ts';

describe('chartQuery', () => {
	it('names only the systems for the bar chart', () => {
		expect(chartQuery({ systems: ['a', 'b'], kind: 'metrics', family: 'micro' })).toEqual({
			systems: 'a,b'
		});
	});

	it('keeps the family of the scatter plot, also the plain one', () => {
		expect(chartQuery({ systems: ['a'], kind: 'precision-recall', family: 'micro' })).toEqual({
			systems: 'a',
			chart: 'precision-recall',
			family: 'micro'
		});
		expect(chartQuery({ systems: ['a'], kind: 'precision-recall', family: '' }).family).toBe('');
	});
});

describe('escapeHtml', () => {
	it('escapes everything that could end an attribute or open a tag', () => {
		expect(escapeHtml(`a"b'c<d>e&f`)).toBe('a&quot;b&#39;c&lt;d&gt;e&amp;f');
	});
});

describe('embedSnippet', () => {
	const src = 'https://app.tira.io/embed/tasks/t/compare/d?systems=a%2Cb';

	it('is a sandboxed, lazily loaded iframe of the given height', () => {
		const snippet = embedSnippet({ src, title: 'TIRA: Metrics', height: 520 });
		expect(snippet).toMatch(/^<iframe\n/);
		expect(snippet).toMatch(/<\/iframe>$/);
		expect(snippet).toContain(`src="${src}"`);
		expect(snippet).toContain('height="520"');
		expect(snippet).toContain('loading="lazy"');
		expect(snippet).toContain(
			'sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"'
		);
		expect(snippet).not.toContain('allow-top-navigation');
	});

	it('cannot be broken out of by a title or an address', () => {
		const snippet = embedSnippet({
			src: 'https://app.tira.io/embed/tasks/x"onload="alert(1)/compare',
			title: '"><script>alert(1)</script>',
			height: 480
		});
		expect(snippet).not.toContain('<script>');
		expect(snippet).not.toContain('"onload');
		expect(snippet.match(/"/g)?.length).toBe(16);
	});

	it('refuses addresses that are not web pages', () => {
		expect(() => embedSnippet({ src: 'javascript:alert(1)', title: 't', height: 480 })).toThrow();
	});
});
