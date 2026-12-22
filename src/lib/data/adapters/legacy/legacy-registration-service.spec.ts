import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { TeamRegistration } from '../../model.ts';
import { createLegacyRegistrationService } from './legacy-registration-service.ts';

function service(fetch: Fetch) {
	return createLegacyRegistrationService({ baseUrl: TEST_BASE_URL, fetch });
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

/** The context `@add_context` puts into every legacy response. */
const baseContext = (role = 'user') => ({
	include_navigation: false,
	user_id: role === 'guest' ? null : 'jonas',
	role,
	organizer_teams: '[]'
});

const REGISTRATION: TeamRegistration = {
	teamName: ' My Team_1 ',
	email: ' jonas@example.org ',
	affiliation: 'Webis',
	country: 'Germany',
	employment: 'PhD Student',
	participation: 'Thesis',
	instructorName: 'Ada',
	instructorEmail: 'ada@example.org',
	questions: 'None',
	members: ['Grace Hopper, Navy, USA', ' ', ' Alan Turing ']
};

/** `data_api.add_registration`'s answer for the team `my-team-1`. */
const REGISTERED = {
	status: 0,
	context: {
		...baseContext(),
		created_group: {
			group_id: 4711,
			invite_link: 'https://www.tira.io/invites/abc',
			group_link: 'https://www.tira.io/g/tira_vm_my-team-1'
		},
		user_is_registered: true,
		vm_id: 'my-team-1',
		user_vms_for_task: ['my-team-1']
	}
};

describe('legacy registration service', () => {
	describe('getRegistrationOptions', () => {
		function respond({
			role = 'user',
			restrictGroups = false,
			names = ['team-a', 'team-b']
		}: { role?: string; restrictGroups?: boolean; names?: string[] } = {}) {
			return fakeFetch((url) =>
				url.pathname.startsWith('/api/task/')
					? json({
							status: 0,
							context: {
								...baseContext(role),
								task: { task_id: 't', restrict_groups: restrictGroups, require_groups: false },
								user_vms_for_task: []
							}
						})
					: json({ status: 0, context: { ...baseContext(role), remaining_team_names: names } })
			);
		}

		it('offers the free team names on a task that restricts them', async () => {
			const fetch = respond({ restrictGroups: true });

			expect(await service(fetch).getRegistrationOptions('t 1')).toEqual({
				restricted: true,
				suggestedTeamNames: ['team-a', 'team-b']
			});
			expect(fetch.urls.map((url) => url.pathname).sort()).toEqual([
				'/api/registration_formular/t%201',
				'/api/task/t%201'
			]);
		});

		it('lets any name be entered on other tasks, like the old form', async () => {
			expect(await service(respond()).getRegistrationOptions('t')).toEqual({
				restricted: false,
				suggestedTeamNames: []
			});
		});

		it('reports a restricted task without free team names as closed', async () => {
			expect(
				await service(respond({ restrictGroups: true, names: [] })).getRegistrationOptions('t')
			).toEqual({ restricted: true, suggestedTeamNames: [] });
		});

		it('rejects guests, although the endpoints are public', async () => {
			expect(
				(await rejection(service(respond({ role: 'guest' })).getRegistrationOptions('t'))).kind
			).toBe('unauthorized');
		});

		it('rejects an unknown task as not found', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'task_id does not exist' }));

			expect((await rejection(service(fetch).getRegistrationOptions('nope'))).kind).toBe(
				'not-found'
			);
		});

		it('rejects with the backend message on other failures', async () => {
			const fetch = fakeFetch(() => json({ status: '1', message: 'database down' }));

			const error = await rejection(service(fetch).getRegistrationOptions('t'));
			expect(error.kind).toBe('server');
			expect(error.message).toContain('database down');
		});
	});

	describe('registerTeam', () => {
		function api(answer: () => Response = () => json(REGISTERED), role = 'user') {
			return fakeFetch((url) => {
				if (url.pathname === '/api/role') {
					return json({
						status: 0,
						role,
						csrf: 'csrf-1',
						organizer_teams: [],
						context: baseContext(role)
					});
				}
				return answer();
			});
		}

		const registration = (fetch: ReturnType<typeof api>) =>
			fetch.requests.find((request) => request.url.pathname.startsWith('/api/registration/'))!;

		it('sends the body of the old form with the CSRF token', async () => {
			const fetch = api();

			await service(fetch).registerTeam('task 1', REGISTRATION);

			const request = registration(fetch);
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe('/api/registration/add_registration/vm/task%201');
			expect(request.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(request.credentials).toBe('include');
			expect(JSON.parse(String(request.body))).toEqual({
				group: 'My Team_1',
				username: 'My Team_1',
				email: 'jonas@example.org',
				affiliation: 'Webis',
				country: 'Germany',
				employment: 'PhD Student',
				participation: 'Thesis',
				instructorName: 'Ada',
				instructorEmail: 'ada@example.org',
				questions: 'None',
				team: 'Grace Hopper, Navy, USA\nAlan Turing'
			});
		});

		it('resolves to the team the backend created from the name', async () => {
			expect(await service(api()).registerTeam('t', REGISTRATION)).toEqual({
				teamId: 'my-team-1',
				teamIds: ['my-team-1'],
				inviteUrl: 'https://forum.tira.io/invites/abc',
				teamUrl: 'https://forum.tira.io/g/tira_vm_my-team-1'
			});
		});

		it('drops links that are not http(s) and adds the team if the list misses it', async () => {
			const fetch = api(() =>
				json({
					status: 0,
					context: {
						...baseContext(),
						created_group: { invite_link: 'javascript:alert(1)', group_link: '/g/x' },
						vm_id: 'my-team-1',
						user_vms_for_task: []
					}
				})
			);

			expect(await service(fetch).registerTeam('t', REGISTRATION)).toEqual({
				teamId: 'my-team-1',
				teamIds: ['my-team-1'],
				inviteUrl: undefined,
				teamUrl: undefined
			});
		});

		it.each(['guest', 'forbidden'])(
			'refuses a %s without sending the registration (E9 has no login check)',
			async (role) => {
				const fetch = api(undefined, role);

				expect((await rejection(service(fetch).registerTeam('t', REGISTRATION))).kind).toBe(
					'unauthorized'
				);
				expect(fetch.paths()).toEqual(['/api/role']);
			}
		);

		it('refuses a name without letters or digits without a request', async () => {
			const fetch = api();

			const error = await rejection(
				service(fetch).registerTeam('t', { ...REGISTRATION, teamName: ' -_- ' })
			);

			expect(error.kind).toBe('invalid-data');
			expect(fetch.requests).toHaveLength(0);
		});

		it('rejects with the backend message if the team name is taken', async () => {
			const message =
				"A team with name 'my-team-1' already exists. Please choose a different name or contact the organizers to add this team to this task";
			const fetch = api(() => json({ status: 1, message }));

			const error = await rejection(service(fetch).registerTeam('t', REGISTRATION));

			expect(error.kind).toBe('server');
			expect(error.message).toContain("A team with name 'my-team-1' already exists");
		});

		it('rejects as forbidden if a restricted task does not allow the name', async () => {
			const fetch = api(() =>
				json({
					status: 1,
					message: 'Encountered an exception: Team name is not allowed "x". Allowed: a\nb'
				})
			);

			expect((await rejection(service(fetch).registerTeam('t', REGISTRATION))).kind).toBe(
				'forbidden'
			);
		});

		it('loads a new CSRF token and registers again if Django refuses the old one', async () => {
			let issued = 0;
			const fetch = fakeFetch((url, request) => {
				if (url.pathname === '/api/role') {
					return json({
						status: 0,
						role: 'user',
						csrf: `csrf-${++issued}`,
						context: baseContext()
					});
				}
				return request.headers.get('x-csrftoken') === 'csrf-3'
					? json(REGISTERED)
					: new Response('<h1>CSRF verification failed. Request aborted.</h1>', { status: 403 });
			});

			// 1st role request: the login check; 2nd: the token; 3rd: the token after the refusal.
			expect((await service(fetch).registerTeam('t', REGISTRATION)).teamId).toBe('my-team-1');
		});

		it('rejects if the answer names no team', async () => {
			const fetch = api(() => json({ status: 0, context: baseContext() }));

			expect((await rejection(service(fetch).registerTeam('t', REGISTRATION))).kind).toBe(
				'invalid-response'
			);
		});

		it('rejects as forbidden on HTTP 405', async () => {
			const fetch = api(() => new Response('', { status: 405 }));

			expect((await rejection(service(fetch).registerTeam('t', REGISTRATION))).kind).toBe(
				'forbidden'
			);
		});
	});
});
