import { describe, expect, it } from 'vitest';
import {
	assertApiSettings,
	isLoopback,
	parseApiUrl,
	parseDataFileName,
	parseDataSourceKind
} from './config.ts';

describe('parseDataSourceKind', () => {
	it('defaults to the file source', () => {
		expect(parseDataSourceKind(undefined)).toBe('file');
		expect(parseDataSourceKind('  ')).toBe('file');
	});

	it('accepts the known kinds in any case', () => {
		expect(parseDataSourceKind('legacy')).toBe('legacy');
		expect(parseDataSourceKind(' V1 ')).toBe('v1');
	});

	it('rejects unknown kinds and names the allowed ones', () => {
		expect(() => parseDataSourceKind('graphql')).toThrow('file, legacy, v1');
	});
});

describe('parseApiUrl', () => {
	it('defaults to the frontend origin', () => {
		expect(parseApiUrl(undefined)).toBe('');
	});

	it('removes trailing slashes', () => {
		expect(parseApiUrl('https://www.tira.io/')).toBe('https://www.tira.io');
		expect(parseApiUrl('http://127.0.0.1:8080/api/')).toBe('http://127.0.0.1:8080/api');
		expect(parseApiUrl('/tira/')).toBe('/tira');
	});

	it('rejects what is not an http(s) URL or path', () => {
		expect(() => parseApiUrl('www.tira.io')).toThrow();
		expect(() => parseApiUrl('ftp://tira.io')).toThrow('http or https');
		expect(() => parseApiUrl('//tira.io')).toThrow();
		expect(() => parseApiUrl('https://tira.io/?x=1')).toThrow('query');
	});

	it('accepts plain http only for loopback hosts', () => {
		expect(parseApiUrl('http://localhost:8080')).toBe('http://localhost:8080');
		expect(parseApiUrl('http://[::1]:8080')).toBe('http://[::1]:8080');
		expect(() => parseApiUrl('http://www.tira.io')).toThrow('https');
	});
});

describe('assertApiSettings', () => {
	const settings = {
		dataSource: 'legacy',
		apiUrl: 'https://api.tira.io',
		legacyApiUrl: 'https://forum.tira.io',
		devProxy: ''
	} as const;

	it.each(['legacy', 'v1'] as const)('wants the servers of both APIs for %s', (dataSource) => {
		expect(() => assertApiSettings({ ...settings, dataSource })).not.toThrow();
		expect(() => assertApiSettings({ ...settings, dataSource, apiUrl: '' })).toThrow(
			'TIRA_API_URL is missing'
		);
		expect(() => assertApiSettings({ ...settings, dataSource, legacyApiUrl: '' })).toThrow(
			'TIRA_LEGACY_API_URL is missing'
		);
	});

	it('takes the current API from the proxy of the development server', () => {
		const proxied = { ...settings, legacyApiUrl: '', devProxy: 'https://forum.tira.io' };
		expect(() => assertApiSettings(proxied)).not.toThrow();
	});

	it('wants nothing for the file source', () => {
		const empty = { dataSource: 'file', apiUrl: '', legacyApiUrl: '', devProxy: '' } as const;
		expect(() => assertApiSettings(empty)).not.toThrow();
	});
});

describe('isLoopback', () => {
	it('recognizes this machine', () => {
		expect(isLoopback('https://127.0.0.1:8080/')).toBe(true);
		expect(isLoopback('http://tira.localhost')).toBe(true);
		expect(isLoopback('https://www.tira.io')).toBe(false);
		expect(isLoopback('https://localhost.tira.io')).toBe(false);
	});
});

describe('parseDataFileName', () => {
	it('defaults to default.json and adds the extension', () => {
		expect(parseDataFileName(undefined)).toBe('default.json');
		expect(parseDataFileName('empty')).toBe('empty.json');
	});

	it('rejects paths', () => {
		expect(() => parseDataFileName('../secrets.json')).toThrow();
		expect(() => parseDataFileName('sub/file.json')).toThrow();
	});
});
