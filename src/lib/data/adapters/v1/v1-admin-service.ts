/**
 * `AdminService` for the planned TIRA 1.0 REST API.
 *
 * The v1 target specification has no working operations for the Admin area yet:
 * - creating a task (V19) is broken, and editing one (`PATCH /v1/tasks/{taskId}`) is not defined;
 * - creating, editing and deleting datasets (V03, V05, V06) are not implemented;
 * - the counts of reviews, teams and software, the workers and the jobs have no v1 operation.
 *
 * The backend behind the v1 API still serves the legacy endpoints, so this service uses them, the
 * way the v1 data source falls back to the legacy leaderboard. Replace a method here once its v1
 * operation exists.
 */
import type { AdminService } from '../../admin-service.ts';
import type { ApiOptions } from '../../internal/http.ts';
import { createLegacyAdminService } from '../legacy/legacy-admin-service.ts';

export function createV1AdminService(options: ApiOptions): AdminService {
	return createLegacyAdminService(options);
}
