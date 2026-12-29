import { afterEach, describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { TeamRegistration } from '../../model.ts';
import { createDemoRegistrationService } from './demo-registration-service.ts';
import { clearRegistrations } from './demo-registrations.ts';
import { createDemoSubmissionService } from './demo-submission-service.ts';
import { createDemoSessionService } from './demo-session-service.ts';
import { decodeSnapshot } from './snapshot.ts';

const VIEWER = { username: 'demo-user', teams: ['demo-team'], organizerOf: [] };

function snapshot(viewer: unknown = VIEWER, registrationRequired: string[] = []) {
	return decodeSnapshot(
		{
			version: 1,
			tasks: [
				{ id: 'pan-2025', name: 'PAN 2025' },
				{ id: 'closed-2025', name: 'Closed 2025' }
			],
			datasets: [],
			systems: [{ team: 'webis', name: 'baseline', kind: 'upload', tasks: ['pan-2025'] }],
			registrationRequired,
			...(viewer ? { viewer } : {})
		},
		'f.json'
	);
}

const REGISTRATION: TeamRegistration = {
	teamName: 'My Team_1',
	email: 'a@example.org',
	affiliation: 'Webis',
	country: 'Germany',
	employment: '',
	participation: '',
	instructorName: '',
	instructorEmail: '',
	questions: '',
	members: []
};

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

afterEach(async () => {
	clearRegistrations();
	await createDemoSessionService(undefined).startLogin('demo', 'state');
});

describe('demo registration service', () => {
	it('asks to register on a task that requires it, then offers only the registered team', async () => {
		const file = snapshot(VIEWER, ['closed-2025']);
		const submissions = createDemoSubmissionService(file.viewer, file.registrationRequired);
		expect(await submissions.getSubmitAccess('closed-2025')).toEqual({
			kind: 'register',
			userId: 'demo-user'
		});
		expect(await submissions.getSubmitAccess('pan-2025')).toEqual({
			kind: 'teams',
			userId: 'demo-user',
			teamIds: ['demo-team']
		});

		const result = await createDemoRegistrationService(file).registerTeam(
			'closed-2025',
			REGISTRATION
		);

		expect(result).toEqual({ teamId: 'my-team-1', teamIds: ['my-team-1'] });
		expect(await submissions.getSubmitAccess('closed-2025')).toEqual({
			kind: 'teams',
			userId: 'demo-user',
			teamIds: ['my-team-1']
		});
	});

	it('lets any free name be entered', async () => {
		expect(
			await createDemoRegistrationService(snapshot()).getRegistrationOptions('pan-2025')
		).toEqual({ restricted: false, suggestedTeamNames: [] });
	});

	it("registers the slug of the name and adds it to the user's teams", async () => {
		const tira = createDemoRegistrationService(snapshot());

		expect(await tira.registerTeam('pan-2025', REGISTRATION)).toEqual({
			teamId: 'my-team-1',
			teamIds: ['demo-team', 'my-team-1']
		});
		expect(
			(await tira.registerTeam('pan-2025', { ...REGISTRATION, teamName: 'Second' })).teamIds
		).toEqual(['demo-team', 'my-team-1', 'second']);
	});

	it.each(['webis', 'Demo Team', 'demo_team'])(
		'rejects the taken name %j like the backend',
		async (teamName) => {
			const error = await rejection(
				createDemoRegistrationService(snapshot()).registerTeam('pan-2025', {
					...REGISTRATION,
					teamName
				})
			);

			expect(error.kind).toBe('server');
			expect(error.message).toContain('already exists');
		}
	);

	it('rejects a name registered before', async () => {
		const tira = createDemoRegistrationService(snapshot());
		await tira.registerTeam('pan-2025', REGISTRATION);

		expect((await rejection(tira.registerTeam('pan-2025', REGISTRATION))).kind).toBe('server');
	});

	it('rejects a name without a slug', async () => {
		expect(
			(
				await rejection(
					createDemoRegistrationService(snapshot()).registerTeam('pan-2025', {
						...REGISTRATION,
						teamName: '***'
					})
				)
			).kind
		).toBe('invalid-data');
	});

	it('rejects an unknown task', async () => {
		const tira = createDemoRegistrationService(snapshot());

		expect((await rejection(tira.getRegistrationOptions('nope'))).kind).toBe('not-found');
		expect((await rejection(tira.registerTeam('nope', REGISTRATION))).kind).toBe('not-found');
	});

	it('rejects guests: without a viewer and after signing out', async () => {
		const withoutViewer = createDemoRegistrationService(snapshot(null));
		expect((await rejection(withoutViewer.registerTeam('pan-2025', REGISTRATION))).kind).toBe(
			'unauthorized'
		);

		const tira = createDemoRegistrationService(snapshot());
		await createDemoSessionService(undefined).logout();
		expect((await rejection(tira.getRegistrationOptions('pan-2025'))).kind).toBe('unauthorized');
		expect((await rejection(tira.registerTeam('pan-2025', REGISTRATION))).kind).toBe(
			'unauthorized'
		);
	});
});
