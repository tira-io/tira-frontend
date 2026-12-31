import { describe, expect, it } from 'vitest';
import { fakeFetch, TEST_BASE_URL } from '../../internal/testing.ts';
import { jsonApi, notFound, tokenStore } from './testing.ts';
import { createV1TeamRegistrationService } from './v1-team-registration-service.ts';

const registration = (attributes: object) => ({
	type: 'registrations',
	id: 'team-a',
	attributes: { displayName: null, email: 'a@a.example', members: null, ...attributes }
});

function service(answer: () => Response) {
	const fetch = fakeFetch(answer);
	const api = createV1TeamRegistrationService({
		baseUrl: TEST_BASE_URL,
		fetch,
		accessToken: tokenStore('t1')
	});
	return { fetch, api };
}

describe('team registration', () => {
	it('calls a team by its ID until it has a name, and leaves out what is unknown', async () => {
		const { api, fetch } = service(() => jsonApi({ data: registration({}) }));

		expect(await api.get('team-a')).toMatchObject({
			id: 'team-a',
			name: 'team-a',
			email: 'a@a.example',
			members: '',
			country: ''
		});
		expect(fetch.paths()).toEqual(['/v1/registrations/team-a']);
	});

	it('has no registration for a team that is not the (signed-in) user’s', async () => {
		const { api } = service(notFound);

		await expect(api.get('team-b')).rejects.toMatchObject({ kind: 'not-found' });
	});

	it('patches the name as displayName, never the ID, and returns the stored details', async () => {
		const { api, fetch } = service(() =>
			jsonApi({ data: registration({ displayName: 'Team A', members: 'Jo\nAl' }) })
		);
		const details = await api.get('team-a');
		const { id, ...changes } = { ...details, name: 'Team A' };

		expect(id).toBe('team-a');
		expect(await api.update('team-a', changes)).toMatchObject({
			name: 'Team A',
			members: 'Jo\nAl'
		});
		const sent = fetch.requests.at(-1)!;
		expect(sent.method).toBe('PATCH');
		expect(JSON.parse(String(sent.body)).data).toMatchObject({
			type: 'registrations',
			id: 'team-a',
			attributes: { displayName: 'Team A' }
		});
		expect(JSON.parse(String(sent.body)).data.attributes).not.toHaveProperty('id');
	});
});
