import { describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '#lib/data/errors.ts';
import { Resource } from './resource.svelte.ts';

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => (resolve = res));
	return { promise, resolve };
}

describe('Resource', () => {
	it('loads once with ensure, and keeps the data visible while it reloads', async () => {
		const load = vi.fn(async () => [1, 2]);
		const resource = new Resource(load);

		expect(resource.value).toBeUndefined();
		await resource.ensure();
		await resource.ensure();
		expect(load).toHaveBeenCalledOnce();
		expect(resource.value).toEqual([1, 2]);

		const reload = resource.load();
		expect(resource.status.kind).toBe('loading');
		expect(resource.value).toEqual([1, 2]);
		await reload;
	});

	it('drops the answer of an earlier load that arrives late', async () => {
		const first = deferred<string>();
		const second = deferred<string>();
		const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
		const resource = new Resource<string>(load);

		const a = resource.load();
		const b = resource.load();
		second.resolve('new');
		await b;
		first.resolve('old');
		await a;

		expect(resource.value).toBe('new');
	});

	it('explains a failure and reports it', async () => {
		const reason = new DataSourceError('unauthorized', 'Sign in');
		const onfailure = vi.fn();
		const resource = new Resource(() => Promise.reject(reason), onfailure);

		await resource.load();

		expect(resource.status.kind).toBe('failed');
		expect(onfailure).toHaveBeenCalledWith(reason);
	});

	it('changes loaded data in place', async () => {
		const resource = new Resource(async () => ['a', 'b']);
		await resource.load();

		resource.update((rows) => rows.filter((row) => row !== 'a'));

		expect(resource.value).toEqual(['b']);
	});
});
