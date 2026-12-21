import { describe, expect, it } from 'vitest';
import {
	dockerLoginCommand,
	formatBackendTime,
	formatImageSize,
	importableInto,
	parseModels,
	registryHost,
	selectedOf,
	trimDetails,
	validateDetails,
	validateNewSoftware
} from './submissions.ts';

describe('selectedOf', () => {
	const items = [{ id: 'a' }, { id: 'b' }];

	it('picks the requested item, or the first', () => {
		expect(selectedOf(items, 'b')).toEqual({ id: 'b' });
		expect(selectedOf(items, 'gone')).toEqual({ id: 'a' });
		expect(selectedOf(items, null)).toEqual({ id: 'a' });
		expect(selectedOf([], 'a')).toBeUndefined();
	});
});

describe('validateDetails', () => {
	it('requires a name and an http(s) paper link if one is given', () => {
		expect(
			validateDetails({ name: ' ', description: '', paperUrl: 'javascript:alert(1)' })
		).toEqual({
			name: 'Enter a name.',
			paperUrl: 'Enter a link that starts with https://.'
		});
		expect(validateDetails({ name: 'bm25', description: '', paperUrl: '' })).toEqual({});
		expect(
			validateDetails({ name: 'bm25', description: '', paperUrl: 'https://aclanthology.org/x' })
		).toEqual({});
	});

	it('trims what is sent and keeps other fields', () => {
		expect(
			trimDetails({ name: ' a ', description: ' b ', paperUrl: ' https://x.org ', reRanker: true })
		).toEqual({ name: 'a', description: 'b', paperUrl: 'https://x.org', reRanker: true });
	});
});

describe('validateNewSoftware', () => {
	it('requires an image and a command', () => {
		expect(validateNewSoftware({ image: '', command: ' ' })).toEqual({
			image: 'Choose or enter the Docker image to run.',
			command: 'Enter the command that runs your software.'
		});
		expect(validateNewSoftware({ image: 'img', command: 'run' })).toEqual({});
	});
});

describe('parseModels', () => {
	it('splits on commas, spaces and lines and drops repetitions', () => {
		expect(parseModels(' a/b, c/d\n a/b  ')).toEqual(['a/b', 'c/d']);
		expect(parseModels('')).toEqual([]);
	});
});

describe('importableInto', () => {
	it('offers submissions of the kind from other tasks, by task and name', () => {
		const submissions = [
			{ id: '1', kind: 'docker', name: 'z', taskId: 'b' },
			{ id: '2', kind: 'docker', name: 'a', taskId: 'b' },
			{ id: '3', kind: 'upload', name: 'u', taskId: 'a' },
			{ id: '4', kind: 'docker', name: 'here', taskId: 'this' },
			{ id: '5', kind: 'docker', name: 'y', taskId: 'a' }
		] as const;
		expect(importableInto(submissions, 'docker', 'this').map(({ id }) => id)).toEqual([
			'5',
			'2',
			'1'
		]);
	});
});

describe('formatBackendTime', () => {
	it('writes out ISO times and keeps the legacy format as it is', () => {
		expect(formatBackendTime('01.05. at 10:11:12')).toBe('01.05. at 10:11:12');
		expect(formatBackendTime('2025-01-01T12:00:00Z')).not.toBe('2025-01-01T12:00:00Z');
	});
});

describe('registryHost', () => {
	it('takes the host of the first image that names one', () => {
		expect(registryHost([{ name: 'ubuntu:22.04' }, { name: 'registry.webis.de/t/team:1' }])).toBe(
			'registry.webis.de'
		);
		expect(registryHost([{ name: 'localhost:5000/team/x' }])).toBe('localhost:5000');
		expect(registryHost([{ name: 'library/ubuntu' }])).toBeUndefined();
		expect(registryHost([])).toBeUndefined();
	});
});

describe('dockerLoginCommand', () => {
	it('passes the password on standard input and quotes both values', () => {
		expect(dockerLoginCommand({ user: 'tira-user', password: "it's" }, 'registry.webis.de')).toBe(
			`echo 'it'\\''s' | docker login --username 'tira-user' --password-stdin registry.webis.de`
		);
		expect(dockerLoginCommand({ user: 'u', password: 'p' }, undefined)).toBe(
			`echo 'p' | docker login --username 'u' --password-stdin`
		);
	});
});

describe('formatImageSize', () => {
	it('uses decimal units', () => {
		expect(formatImageSize(512)).toBe('512 B');
		expect(formatImageSize(1_288_490_188)).toBe('1.3 GB');
	});
});
