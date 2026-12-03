import { describe, expect, it } from 'vitest';
import { isHttpUrl, parseJsonText, toJsonText } from './json-field.ts';

describe('toJsonText', () => {
	it('shows nothing for a value that is not set', () => {
		expect(toJsonText(undefined)).toBe('');
		expect(toJsonText(null)).toBe('');
	});

	it('indents JSON by two spaces', () => {
		expect(toJsonText({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}');
	});
});

describe('parseJsonText', () => {
	it('treats an empty text as not set', () => {
		expect(parseJsonText('  \n')).toEqual({ ok: true, value: undefined });
	});

	it('parses valid JSON', () => {
		expect(parseJsonText('{"a": 1}')).toEqual({ ok: true, value: { a: 1 } });
	});

	it('explains invalid JSON', () => {
		const parsed = parseJsonText('{a: 1}');
		expect(parsed.ok).toBe(false);
		expect(!parsed.ok && parsed.error).toMatch(/^This is not valid JSON: /);
	});
});

describe('isHttpUrl', () => {
	it.each(['https://tira.io', ' http://example.com/x '])('accepts %s', (url) => {
		expect(isHttpUrl(url)).toBe(true);
	});

	it.each(['tira.io', 'ftp://example.com', 'javascript:alert(1)', ''])('rejects %s', (url) => {
		expect(isHttpUrl(url)).toBe(false);
	});
});
