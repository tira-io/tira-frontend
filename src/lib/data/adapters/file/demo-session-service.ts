/**
 * `SessionService` for the file data source: nothing leaves the browser. The demo is signed in as
 * the `viewer` of the data file; without one, everybody is a guest and signing in does nothing.
 * Signing out is remembered for the browser tab, so it survives a reload.
 */
import { GUEST, type SessionService, type SignedInUser } from '../../session-service.ts';

const SIGNED_OUT_KEY = 'tira-demo-signed-out';

export function createDemoSessionService(viewer: SignedInUser | undefined): SessionService {
	return {
		getViewer: async () => (viewer && !readSignedOut() ? withGroups(viewer) : GUEST),

		loginProviders: async () => [{ id: 'demo', name: 'the demo' }],

		async startLogin() {
			writeSignedOut(false);
			return undefined;
		},

		/** Not used: `startLogin` does everything. */
		async completeLogin() {},

		async logout() {
			writeSignedOut(true);
		}
	};
}

/** What the backend would tell: the groups that follow from the teams, organizations and role. */
export function withGroups(viewer: SignedInUser): SignedInUser {
	if (viewer.groups) return viewer;
	const groups = [
		...(viewer.admin ? ['admins'] : []),
		...viewer.organizerOf.map((organization) => `tira_org_${organization}`),
		...viewer.teams.map((team) => `tira_vm_${team}`)
	];
	return { ...viewer, groups };
}

/** Kept in memory as well, for browsers that block storage (private mode). */
let signedOut = false;

/** Whether the demo user signed out in this tab; the demo submission service follows it. */
export function readSignedOut(): boolean {
	try {
		return signedOut || globalThis.sessionStorage?.getItem(SIGNED_OUT_KEY) === '1';
	} catch {
		return signedOut;
	}
}

function writeSignedOut(value: boolean): void {
	signedOut = value;
	try {
		if (value) globalThis.sessionStorage?.setItem(SIGNED_OUT_KEY, '1');
		else globalThis.sessionStorage?.removeItem(SIGNED_OUT_KEY);
	} catch {
		// Storage blocked: the in-memory state lasts until the page reloads.
	}
}
