import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccessTokenStore } from './access-token.ts';
import { memoryStorage } from './testing.ts';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('access token', () => {
	it('is kept for the other tabs until it is discarded', () => {
		const storage = memoryStorage();
		const store = createAccessTokenStore(storage);
		const otherTab = createAccessTokenStore(storage);
		expect(store.current()).toBeUndefined();

		store.save('t1', 60);
		expect(store.current()).toBe('t1');
		expect(otherTab.current()).toBe('t1');

		otherTab.discard();
		expect(store.current()).toBeUndefined();
	});

	it('ends when it expires', () => {
		const store = createAccessTokenStore(memoryStorage());
		store.save('t1', 60);

		vi.advanceTimersByTime(59_999);
		expect(store.current()).toBe('t1');
		vi.advanceTimersByTime(1);
		expect(store.current()).toBeUndefined();
	});

	it('is only discarded by its own value, not by an older one', () => {
		const store = createAccessTokenStore(memoryStorage());
		store.save('new', 60);

		store.discard('old');
		expect(store.current()).toBe('new');
		store.discard('new');
		expect(store.current()).toBeUndefined();
	});

	it('lasts until the page is closed where storage is blocked', () => {
		const store = createAccessTokenStore(() => {
			throw new Error('blocked');
		});
		store.save('t1', 60);
		expect(store.current()).toBe('t1');
		store.discard();
		expect(store.current()).toBeUndefined();
	});

	it.each(['{broken', '{}', '"text"', 'null', '{"value":"","expiresAt":9e15}', '{"value":"t"}'])(
		'ignores the unreadable entry %s',
		(entry) => {
			const storage = memoryStorage();
			storage().setItem('tira-access-token', entry);
			expect(createAccessTokenStore(storage).current()).toBeUndefined();
		}
	);

	it('reports changes in this tab and in others, until the listener is removed', () => {
		const events = new EventTarget();
		vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
		vi.stubGlobal('removeEventListener', events.removeEventListener.bind(events));
		const fromOtherTab = (key: string | null) =>
			events.dispatchEvent(Object.assign(new Event('storage'), { key }));
		const store = createAccessTokenStore(memoryStorage());
		const listener = vi.fn();
		const stop = store.onChange(listener);

		store.save('t1', 60);
		store.discard();
		expect(listener).toHaveBeenCalledTimes(2);
		store.discard(); // Nothing to forget.
		fromOtherTab('something-else');
		expect(listener).toHaveBeenCalledTimes(2);

		fromOtherTab('tira-access-token');
		fromOtherTab(null); // Everything was cleared.
		expect(listener).toHaveBeenCalledTimes(4);

		stop();
		store.save('t2', 60);
		fromOtherTab('tira-access-token');
		expect(listener).toHaveBeenCalledTimes(4);
	});
});
