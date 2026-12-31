import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './markdown.ts';

describe('parseInline', () => {
	it('finds emphasis, code and links, and keeps everything else as text', () => {
		expect(parseInline('a **b** *c* `d` [e](https://x.org/y) <b>f</b>')).toEqual([
			{ kind: 'text', text: 'a ' },
			{ kind: 'strong', text: 'b' },
			{ kind: 'text', text: ' ' },
			{ kind: 'em', text: 'c' },
			{ kind: 'text', text: ' ' },
			{ kind: 'code', text: 'd' },
			{ kind: 'text', text: ' ' },
			{ kind: 'link', text: 'e', href: 'https://x.org/y' },
			{ kind: 'text', text: ' <b>f</b>' }
		]);
	});

	it('does not make links of other schemes, and links bare URLs without the full stop', () => {
		expect(parseInline('[x](javascript:alert(1))')).toEqual([
			{ kind: 'text', text: '[x](javascript:alert(1))' }
		]);
		expect(parseInline('See https://tira.io/docs.')).toEqual([
			{ kind: 'text', text: 'See ' },
			{ kind: 'link', text: 'https://tira.io/docs', href: 'https://tira.io/docs' },
			{ kind: 'text', text: '.' }
		]);
	});
});

describe('parseMarkdown', () => {
	it('splits paragraphs, headings and lists', () => {
		const blocks = parseMarkdown('# Title\nfirst\nsecond\n\n- a\n- b\n\n1. one\n2. two');
		expect(blocks.map(({ kind }) => kind)).toEqual(['heading', 'paragraph', 'list', 'list']);
		expect(blocks[1]).toEqual({
			kind: 'paragraph',
			inline: [{ kind: 'text', text: 'first second' }]
		});
		expect(blocks[2]).toMatchObject({ ordered: false });
		expect(blocks[3]).toMatchObject({ ordered: true });
	});
});
