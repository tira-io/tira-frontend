import { describe, expect, it } from 'vitest';
import { htmlToRichText, markdownToRichText, plainTextToRichText } from './rich-text.ts';

describe('htmlToRichText', () => {
	it('keeps paragraphs and http(s) links', () => {
		expect(
			htmlToRichText(
				'<p>The <a href="https://touche.webis.de/clef20">2020 task</a> on touche.</p><p>Second &amp; last.</p>'
			)
		).toEqual([
			[
				{ text: 'The ' },
				{ text: '2020 task', href: 'https://touche.webis.de/clef20' },
				{ text: ' on touche.' }
			],
			[{ text: 'Second & last.' }]
		]);
	});

	it('never keeps markup or unsafe links', () => {
		const result = htmlToRichText(
			'<p onclick="x()">Hi <img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">click</a></p>'
		);
		expect(result).toEqual([[{ text: 'Hi click' }]]);
	});

	it('treats text as text, also when it looks like a tag after decoding', () => {
		expect(htmlToRichText('<p>&lt;b&gt;bold&lt;/b&gt; &#169; &#x2764;</p>')).toEqual([
			[{ text: '<b>bold</b> © ❤' }]
		]);
	});

	it('collapses whitespace and drops empty paragraphs', () => {
		expect(htmlToRichText('<p>  a\n  b </p><p> </p>line<br>break')).toEqual([
			[{ text: 'a b' }],
			[{ text: 'line' }],
			[{ text: 'break' }]
		]);
	});
});

describe('plainTextToRichText', () => {
	it('splits paragraphs at blank lines', () => {
		expect(plainTextToRichText('First\nstill first\n\nSecond')).toEqual([
			[{ text: 'First still first' }],
			[{ text: 'Second' }]
		]);
	});
});

describe('markdownToRichText', () => {
	it('keeps paragraphs and http(s) links', () => {
		expect(
			markdownToRichText(
				'The [2020 task](https://touche.webis.de/clef20) on\ntouche.\n\nSee <p>[here](<https://a.test/x> "Title")</p>'
			)
		).toEqual([
			[
				{ text: 'The ' },
				{ text: '2020 task', href: 'https://touche.webis.de/clef20' },
				{ text: ' on touche.' }
			],
			[{ text: 'See' }],
			[{ text: 'here', href: 'https://a.test/x' }]
		]);
	});

	it('never makes an unsafe link', () => {
		expect(markdownToRichText('[a](javascript:alert) [b](x"onclick="y)')).toEqual([
			[{ text: 'a b' }]
		]);
	});
});
