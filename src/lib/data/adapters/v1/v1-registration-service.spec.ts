import { describe, expect, it } from 'vitest';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { TeamRegistration } from '../../model.ts';
import { createV1RegistrationService } from './v1-registration-service.ts';

function service(fetch: Fetch) {
	return createV1RegistrationService({ baseUrl: TEST_BASE_URL, fetch });
}

/** A fake API that hands out the CSRF token (PROPOSAL A4) and answers everything else with `handler`. */
function api(handler: (url: URL, request: RecordedRequest) => Response) {
	return fakeFetch((url, request) =>
		url.pathname === '/v1/auth/csrf' ? json({ csrfToken: 'csrf-1' }) : handler(url, request)
	);
}

const writes = (fetch: ReturnType<typeof api>) =>
	fetch.requests.filter((request) => request.url.pathname !== '/v1/auth/csrf');

const problem = (status: number, detail: string) =>
	new Response(JSON.stringify({ title: 'Problem', detail }), {
		status,
		headers: { 'content-type': 'application/problem+json' }
	});

const REGISTRATION: TeamRegistration = {
	teamName: ' My Team ',
	email: 'jonas@example.org ',
	affiliation: 'Webis',
	country: 'Germany',
	employment: 'PhD Student',
	participation: 'Thesis',
	instructorName: '',
	instructorEmail: '',
	questions: '',
	members: [' grace ', '', 'alan']
};

/** PROPOSAL G2's answer. */
const CREATED = {
	uri: 'https://www.tira.io/v1/tasks/t/registrations/01J0000000000000000000000',
	registration: {
		id: '01J0000000000000000000000',
		teamId: 'my-team',
		inviteUrl: 'https://www.tira.io/invites/abc',
		teamUrl: 'https://www.tira.io/g/tira_vm_my-team'
	},
	teamIds: ['old-team', 'my-team']
};

describe('v1 registration service (proposed endpoints)', () => {
	describe('getRegistrationOptions', () => {
		it('reads the team names the form offers', async () => {
			const fetch = fakeFetch(() => json({ restricted: true, teamNames: ['team-a', 'team-b'] }));

			expect(await service(fetch).getRegistrationOptions('t 1')).toEqual({
				restricted: true,
				suggestedTeamNames: ['team-a', 'team-b']
			});
			expect(fetch.urls[0].pathname).toBe('/v1/tasks/t%201/registration-options');
			expect(fetch.requests[0].credentials).toBe('include');
		});

		it('reads an unrestricted task as "any name"', async () => {
			expect(
				await service(
					fakeFetch(() => json({ restricted: false, teamNames: [] }))
				).getRegistrationOptions('t')
			).toEqual({ restricted: false, suggestedTeamNames: [] });
		});

		it.each([
			[401, 'unauthorized'],
			[403, 'forbidden'],
			[404, 'not-found']
		])('maps HTTP %i to %s', async (status, kind) => {
			const fetch = fakeFetch(() => problem(status, 'Registration is closed'));

			await expect(service(fetch).getRegistrationOptions('t')).rejects.toMatchObject({ kind });
		});
	});

	describe('registerTeam', () => {
		it('posts the registration as camelCase JSON with the CSRF token', async () => {
			const fetch = api(() => json(CREATED, 201));

			await service(fetch).registerTeam('t', REGISTRATION);

			const [request] = writes(fetch);
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe('/v1/tasks/t/registrations');
			expect(request.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(request.credentials).toBe('include');
			expect(JSON.parse(String(request.body))).toEqual({
				teamName: 'My Team',
				email: 'jonas@example.org',
				affiliation: 'Webis',
				country: 'Germany',
				employment: 'PhD Student',
				participation: 'Thesis',
				instructorName: '',
				instructorEmail: '',
				questions: '',
				members: ['grace', 'alan']
			});
		});

		it('resolves to the team the backend created', async () => {
			expect(await service(api(() => json(CREATED, 201))).registerTeam('t', REGISTRATION)).toEqual({
				teamId: 'my-team',
				teamIds: ['old-team', 'my-team'],
				inviteUrl: 'https://forum.tira.io/invites/abc',
				teamUrl: 'https://forum.tira.io/g/tira_vm_my-team'
			});
		});

		it('adds the new team if the list misses it and drops links that are not http(s)', async () => {
			const fetch = api(() =>
				json({ registration: { teamId: 'my-team', inviteUrl: 'javascript:x' }, teamIds: [] }, 201)
			);

			expect(await service(fetch).registerTeam('t', REGISTRATION)).toEqual({
				teamId: 'my-team',
				teamIds: ['my-team'],
				inviteUrl: undefined,
				teamUrl: undefined
			});
		});

		it('rejects a taken name with the problem detail as a server error', async () => {
			const fetch = api(() => problem(409, 'The team name "my-team" is taken'));

			const error = await service(fetch)
				.registerTeam('t', REGISTRATION)
				.catch((reason: unknown) => reason);

			expect(error).toMatchObject({ kind: 'server', status: 409 });
			expect(String(error)).toContain('The team name "my-team" is taken');
		});

		it.each([
			[401, 'unauthorized'],
			[403, 'forbidden'],
			[422, 'server'],
			[500, 'server']
		])('maps HTTP %i to %s', async (status, kind) => {
			const fetch = api(() => problem(status, 'No'));

			await expect(service(fetch).registerTeam('t', REGISTRATION)).rejects.toMatchObject({ kind });
		});

		it('refuses a name without letters or digits without a request', async () => {
			const fetch = api(() => json(CREATED, 201));

			await expect(
				service(fetch).registerTeam('t', { ...REGISTRATION, teamName: '***' })
			).rejects.toMatchObject({ kind: 'invalid-data' });
			expect(fetch.requests).toHaveLength(0);
		});

		it('rejects an answer without the team', async () => {
			const fetch = api(() => json({ uri: 'x' }, 201));

			await expect(service(fetch).registerTeam('t', REGISTRATION)).rejects.toMatchObject({
				kind: 'invalid-response'
			});
		});
	});
});
