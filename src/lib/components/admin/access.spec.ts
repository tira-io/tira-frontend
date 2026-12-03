import { describe, expect, it } from 'vitest';
import { GUEST, type SignedInUser } from '#lib/data/session-service.ts';
import { canAdministerTask, canCreateTasks, isPlatformAdmin } from './access.ts';

function user(roles: Partial<Pick<SignedInUser, 'admin' | 'organizerOf'>> = {}): SignedInUser {
	return { kind: 'user', username: 'u', admin: false, teams: [], organizerOf: [], ...roles };
}

const touche = { organizer: { id: 'webis', name: 'Webis' } };

describe('canAdministerTask', () => {
	it('lets admins administer every task', () => {
		expect(canAdministerTask(user({ admin: true }), touche)).toBe(true);
		expect(canAdministerTask(user({ admin: true }), { organizer: undefined })).toBe(true);
	});

	it('lets organizers administer the tasks of their organizers only', () => {
		expect(canAdministerTask(user({ organizerOf: ['webis'] }), touche)).toBe(true);
		expect(canAdministerTask(user({ organizerOf: ['other'] }), touche)).toBe(false);
		expect(canAdministerTask(user({ organizerOf: ['webis'] }), { organizer: undefined })).toBe(
			false
		);
	});

	it('refuses guests, participants, and an unknown viewer or task', () => {
		expect(canAdministerTask(GUEST, touche)).toBe(false);
		expect(canAdministerTask(user(), touche)).toBe(false);
		expect(canAdministerTask(undefined, touche)).toBe(false);
		expect(canAdministerTask(user({ admin: true }), undefined)).toBe(false);
	});
});

describe('canCreateTasks', () => {
	it('is for admins and organizers', () => {
		expect(canCreateTasks(user({ admin: true }))).toBe(true);
		expect(canCreateTasks(user({ organizerOf: ['webis'] }))).toBe(true);
		expect(canCreateTasks(user())).toBe(false);
		expect(canCreateTasks(GUEST)).toBe(false);
		expect(canCreateTasks(undefined)).toBe(false);
	});
});

describe('isPlatformAdmin', () => {
	it('is only for admins, not organizers', () => {
		expect(isPlatformAdmin(user({ admin: true }))).toBe(true);
		expect(isPlatformAdmin(user({ organizerOf: ['webis'] }))).toBe(false);
		expect(isPlatformAdmin(GUEST)).toBe(false);
	});
});
