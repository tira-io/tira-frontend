import { describe, expect, it } from 'vitest';
import { cspDirectives } from './csp.ts';

describe('cspDirectives', () => {
	it('allows requests to the origin of an absolute API URL only', () => {
		expect(cspDirectives('https://www.tira.io/api')['connect-src']).toEqual([
			'self',
			'https://www.tira.io'
		]);
	});

	it('allows only the own origin for an API on it', () => {
		expect(cspDirectives('')['connect-src']).toEqual(['self']);
		expect(cspDirectives('/tira')['connect-src']).toEqual(['self']);
	});

	it('runs no scripts from elsewhere and no plugins', () => {
		const directives = cspDirectives('https://www.tira.io');
		expect(directives['script-src']).toEqual(['self']);
		expect(directives['object-src']).toEqual(['none']);
		expect(directives['base-uri']).toEqual(['self']);
	});
});
