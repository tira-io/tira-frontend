/**
 * `TeamRegistrationService` for the TIRA REST API v1 (`/v1/registrations`). A team's registration
 * has the team's ID as its ID; the members of the team may read and change it.
 */
import { DataSourceError } from '../../errors.ts';
import { assertOk } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import type { TeamDetails } from '../../model.ts';
import type { TeamRegistrationService } from '../../team-registration-service.ts';
import {
	createJsonApiClient,
	fetchResource,
	type Resource,
	type V1ApiOptions
} from './json-api.ts';

const REGISTRATIONS = '/v1/registrations';

export function createV1TeamRegistrationService(api: V1ApiOptions): TeamRegistrationService {
	const http = createJsonApiClient(api);
	const path = (teamId: string) => `${REGISTRATIONS}/${encodeURIComponent(teamId)}`;

	return {
		async get(teamId) {
			const resource = await fetchResource(http, path(teamId));
			if (!resource) {
				throw new DataSourceError('not-found', `The team ${teamId} has no registration of yours`);
			}
			return toDetails(resource);
		},

		async update(teamId, { name, ...details }) {
			const response = await http.patch(path(teamId), {
				body: {
					data: { type: 'registrations', id: teamId, attributes: { displayName: name, ...details } }
				}
			});
			if (response.status === 400) {
				throw new DataSourceError('invalid-data', `${response.label}: the details are not valid`);
			}
			if (response.status === 404) {
				throw new DataSourceError('not-found', `The team ${teamId} has no registration of yours`);
			}
			const data = JsonObject.from(assertOk(response).body, response.label).object('data');
			return toDetails({ id: data.nonEmptyString('id'), attributes: data.object('attributes') });
		}
	};
}

function toDetails({ id, attributes }: Pick<Resource, 'id' | 'attributes'>): TeamDetails {
	const text = (field: string) => attributes.optionalString(field) ?? '';
	return {
		id,
		name: text('displayName') || id,
		email: text('email'),
		affiliation: text('affiliation'),
		country: text('country'),
		employment: text('employment'),
		participation: text('participation'),
		instructorName: text('instructorName'),
		instructorEmail: text('instructorEmail'),
		questions: text('questions'),
		members: text('members')
	};
}
