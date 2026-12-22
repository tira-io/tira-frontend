# Legacy endpoints in the new frontend

Every backend endpoint the old Vue frontend uses (E1–E73 of
`current_tira_frontend_specification.yml` and the audit `frontend-api-endpoints.md` in the TIRA
repository), the method of the new frontend's data layer that calls it in the **legacy** source,
and what replaces it in the **v1** source. Each method mirrors what the old frontend did with the
endpoint; the legacy quirks are handled in the adapter (see its header comment), so nothing outside
`src/lib/data/adapters/legacy/` knows them.

v1 column: `Vnn` is an operation of the v1 target specification (`new_merged_tira_specification.yml`);
the other IDs are proposals:

| Prefix  | Proposal                                                                                  |
| ------- | ----------------------------------------------------------------------------------------- |
| P, A    | [`v1-submission-api-proposal.md`](v1-submission-api-proposal.md) (submit wizard, sign-in) |
| G, C    | [`v1-proposal/registration-and-claims.md`](v1-proposal/registration-and-claims.md)        |
| S       | [`v1-proposal/software.md`](v1-proposal/software.md)                                      |
| R       | [`v1-proposal/runs.md`](v1-proposal/runs.md)                                              |
| T       | [`v1-proposal/tirex.md`](v1-proposal/tirex.md)                                            |
| Q       | [`v1-proposal/search.md`](v1-proposal/search.md)                                          |
| L, Y, M | [`v1-proposal/admin-and-catalog.md`](v1-proposal/admin-and-catalog.md)                    |

Each proposal has an OpenAPI 3.0.3 file next to it. "fallback" means the v1 adapter still calls the
legacy endpoint until the proposal is implemented in the backend.

## Bootstrap and session

| ID  | Legacy endpoint                             | New frontend (legacy source)                                                                                               | v1                    |
| --- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| E1  | `GET /.well-known/tira/client`              | `SessionService.startLogin`, `logout`                                                                                      | A1, A2                |
| E2  | `GET /info`                                 | `DataSource.getStatistics`                                                                                                 | `/info` (kept)        |
| E3  | `GET /api/role`                             | `SessionService.getViewer`; CSRF token of all writes (`write-client.ts`); guest check of `registerTeam`, `getSubmitAccess` | A3 (V31 extended), A4 |
| E4  | `GET {api}session/csrf` (Discourse)         | `SessionService.logout` (URL fixed: joined with `/`)                                                                       | A4                    |
| E5  | `DELETE {logout}session/{user}` (Discourse) | `SessionService.logout`                                                                                                    | A2                    |

Signing in goes to Discourse's page `/login` on the `login` host of E1, which is the API's host:
Discourse's cookies are host-only, so a session of another host (`forum.tira.io`) would not reach the
API. The way back needs a permalink in Discourse, see "Sign-in" in [deployment.md](deployment.md).

## Tasks, registration, team page

| ID  | Legacy endpoint                                            | New frontend (legacy source)                                                                                                                                                                          | v1                  |
| --- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| E6  | `GET /api/task-list`                                       | `DataSource.listTasks`                                                                                                                                                                                | V18                 |
| E7  | `GET /api/task/{task_id}`                                  | `DataSource.getTask`, `listTaskDatasets`; `SubmissionService.getSubmitAccess`; `RegistrationService.getRegistrationOptions`; `AdminService.getTaskSettings`, `listDatasets`; read before `updateTask` | V20, P1, G1, M1, M4 |
| E8  | `GET /api/registration_formular/{task_id}`                 | `RegistrationService.getRegistrationOptions`                                                                                                                                                          | G1                  |
| E9  | `POST /api/registration/add_registration/vm/{task_id}`     | `RegistrationService.registerTeam`                                                                                                                                                                    | G2 (V24)            |
| E10 | `GET /api/task/{task_id}/user/{user_id}`                   | `SoftwareService.getDockerEnvironment`, `getRegistryCredentials` (never with `force-refresh`)                                                                                                         | S8, S10             |
| E11 | `GET …/refresh-docker-images`                              | `SoftwareService.getDockerEnvironment({ refresh: true })`                                                                                                                                             | S9                  |
| E12 | `GET …/software/running/{force_cache_refresh}`             | `SoftwareService.listJobs`; ownership check of `stopJob`                                                                                                                                              | S13                 |
| E13 | `GET /api/submissions-for-task/{task_id}/{user_id}/{type}` | `SoftwareService.listSoftware` (`docker`, `code`), `listUploadGroups` (`upload`)                                                                                                                      | S1 (V25), S2        |
| E14 | `GET /api/re-ranking-datasets/{task_id}`                   | `SoftwareService.listReRankingDatasets`; dataset of re-rankers in `runSoftware`                                                                                                                       | S11                 |
| E15 | `GET /api/token/{vm_id}`                                   | `SubmissionService.getCliToken`                                                                                                                                                                       | P2                  |
| E16 | `POST /api/add_software_submission_git_repository/…`       | `SoftwareService.createCodeRepository`                                                                                                                                                                | S12 (V26)           |

## Datasets

| ID  | Legacy endpoint                 | New frontend (legacy source)      | v1  |
| --- | ------------------------------- | --------------------------------- | --- |
| E17 | `GET /api/dataset/{dataset_id}` | `AdminService.getDatasetSettings` | M5  |
| E18 | `GET /v1/datasets/all`          | `DataSource.listDatasets`         | V02 |
| E19 | `GET /v1/datasets/view/{id}`    | `DataSource.getDataset`           | V04 |

## Runs, evaluations, reviews

| ID  | Legacy endpoint                                              | New frontend (legacy source)                                                                   | v1                        |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------- |
| E20 | `GET /api/evaluations/{task_id}/{dataset_id}`                | `DataSource.getLeaderboard`; with `?show_only_unreviewed=true` `RunService.listUnreviewedRuns` | L1 (fallback); R12        |
| E21 | `GET /api/evaluations-of-vm/{task_id}/{vm_id}`               | `RunService.listTeamRuns`                                                                      | R1 (V22)                  |
| E22 | `GET /api/evaluations_of_run/{vm_id}/{run_id}`               | `RunService.listEvaluations`; read before E24 and E25                                          | R2                        |
| E23 | `GET /api/review/{dataset_id}/{vm_id}/{run_id}`              | `RunService.inspectRun`                                                                        | R4 (V16), R5              |
| E24 | `GET /publish/{vm_id}/{dataset_id}/{run_id}/{value}`         | `RunService.setPublished` (the run and each of its evaluations)                                | R7 (V14)                  |
| E25 | `GET /blind/{vm_id}/{dataset_id}/{run_id}/{value}`           | `RunService.setBlinded` (the run and each of its evaluations)                                  | R7 (V14)                  |
| E26 | `POST /tira-admin/edit-review/{dataset_id}/{vm_id}/{run_id}` | `RunService.saveReview`                                                                        | R6 (V17)                  |
| E27 | `GET /grpc/{vm_id}/run_eval/{dataset_id}/{run_id}`           | `RunService.evaluateRun`                                                                       | R3                        |
| E28 | `GET /grpc/{vm_id}/run_delete/{dataset_id}/{run_id}`         | `RunService.deleteRun`                                                                         | R8 (V15)                  |
| E29 | `GET /task/{task_id}/vm/{vm_id}/run_details/{run_id}`        | `RunService.getRunDetails`                                                                     | R9                        |
| E30 | `GET /task/…/view/{run_id}/metadata/{metadata}`              | `RunService.getRunMetadata`                                                                    | R10                       |
| E31 | `GET /task/…/download/{run_id}.zip` (link)                   | `LeaderboardEntry.links.download`, `links.results`                                             | link in L1/R1             |
| E32 | `GET /serp/…` (link)                                         | `LeaderboardEntry.links.serp`                                                                  | link in L1/R1 (V30 tools) |
| E33 | `GET /diffir/{task_id}/{topk}/{run_1}/{run_2}` (link)        | `RunService.getComparisonUrl` (resolved against the API; admins only)                          | R11 (V30 tools)           |

## Software submissions (Docker, code)

| ID  | Legacy endpoint                                                     | New frontend (legacy source)                                                                                | v1        |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------- |
| E34 | `POST /task/{task_id}/vm/{vm_id}/add_software/docker`               | `SoftwareService.addDockerSoftware`                                                                         | S4 (V26)  |
| E35 | `GET …/delete_software/docker/{id}`                                 | `SoftwareService.deleteSoftware`                                                                            | S6        |
| E36 | `POST …/save_software/docker/{id}`                                  | `SoftwareService.updateSoftware` (with CSRF, unlike the old frontend, M4)                                   | S5        |
| E37 | `POST …/save_software/upload/{upload_id}`                           | `SubmissionService.createUploadGroup` (naming); `SoftwareService.updateUploadGroup` (keeps stored metadata) | P3, S5    |
| E38 | `GET /api/docker-softwares-details/{vm_id}/{id}`                    | `SoftwareService.getSoftware`, `listSoftware` (details per software)                                        | S3        |
| E39 | `POST /grpc/{task_id}/{vm_id}/run_execute/docker/…`                 | `SoftwareService.runSoftware` (environment variables, mounts, re-ranking)                                   | S7        |
| E40 | `GET /grpc/{task_id}/{user_id}/stop_docker_software/{run_id}`       | `SoftwareService.stopJob` (only jobs of the team)                                                           | S14       |
| E41 | `GET /api/huggingface_model_mounts/vm/{vm_id}/{hf_model}`           | `SubmissionService.mountHuggingFaceModel` (last step of the wizard)                                         | P5        |
| E42 | `GET /api/submissions-of-user/{vm_id}`                              | `SoftwareService.listImportableSubmissions`                                                                 | S15 (V32) |
| E43 | `GET /api/import-submission/…`                                      | `SoftwareService.importSubmission` (reports failure, unlike the old frontend, M7)                           | S16 (V26) |
| E48 | `GET /data-download/git-repo-template/{vm_id}/{task_id}.zip` (link) | `SubmissionService.getActionTemplateUrl`                                                                    | P6        |

## Run uploads

| ID  | Legacy endpoint                                               | New frontend (legacy source)                                                               | v1       |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------- |
| E44 | `GET /task/{task_id}/vm/{vm_id}/add_software/upload`          | `SubmissionService.createUploadGroup` (`rename_to` encoded, M6)                            | P3 (V26) |
| E45 | `GET …/upload-delete/{upload_id}`                             | `SoftwareService.deleteUploadGroup` (deletes the given group, unlike the old frontend, M6) | S6       |
| E46 | `POST …/upload/{dataset_id}/{upload_id}`                      | `SubmissionService.uploadRun` (`new-submission` without a group)                           | P4       |
| E47 | `GET /api/upload-group-details/{task_id}/{vm_id}/{upload_id}` | `SoftwareService.getUploadGroup`; pre-check of `updateUploadGroup`, `deleteUploadGroup`    | S3       |

## Anonymous submissions

The TIRA client prints `<TIRA>/claim-submission/<id>` after an anonymous upload (the old
frontend's claim page). The new frontend serves that path and forwards it at once to
`/claim#<id>`, so the secret ID leaves the path; a guest's ID waits in the tab's session storage
while they sign in, because the sign-in returns to the path without the hash.

| ID  | Legacy endpoint                                              | New frontend (legacy source)                | v1  |
| --- | ------------------------------------------------------------ | ------------------------------------------- | --- |
| E49 | `GET /v1/anonymous/{uuid}`                                   | `AnonymousSubmissionService.getSubmission`  | C1  |
| E50 | `POST /v1/anonymous/claim/{vm_id}/{uuid}`                    | `AnonymousSubmissionService.claim`          | C3  |
| E51 | `GET /v1/anonymous/view/{uuid}/metadata/{metadata}`          | `AnonymousSubmissionService.getMetadata`    | C2  |
| E52 | `GET /v1/anonymous/{uuid}.zip` (link)                        | `AnonymousSubmissionService.getDownloadUrl` | C4  |
| E53 | `GET /v1/anonymous/view/{uuid}/jupyter-notebook.html` (link) | `AnonymousSubmissionService.getNotebookUrl` | C5  |

## Organizers and admins

| ID  | Legacy endpoint                                                  | New frontend (legacy source)                                              | v1                 |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------ |
| E54 | `GET /api/count-of-missing-reviews/{task_id}`                    | `AdminService.listMissingReviews`                                         | M11 (fallback)     |
| E55 | `GET /api/count-of-team-submissions/{task_id}`                   | `AdminService.listRegisteredTeams`                                        | M12 (fallback)     |
| E56 | `GET /api/count-of-team-software/{task_id}`                      | `AdminService.listTeamSoftware`                                           | M13 (fallback)     |
| E57 | `GET /api/count-of-team-software-executions/{task_id}`           | `AdminService.listSoftwareExecutions`                                     | M13 (fallback)     |
| E58 | `GET /v1/admin/registered-workers/admin`                         | `AdminService.listWorkers`                                                | M15 (fallback)     |
| E59 | `GET /v1/admin/active-jobs/admin/{task_id}`                      | `AdminService.listRunningJobs`                                            | M14 (fallback)     |
| E60 | `POST /tira-admin/{organizer_id}/create-task`                    | `AdminService.createTask`                                                 | M2 (V19, fallback) |
| E61 | `POST /tira-admin/edit-task/{task_id}`                           | `AdminService.updateTask` (keeps registered teams and aggregated results) | M3 (fallback)      |
| E62 | `POST /tira-admin/add-dataset/{task_id}`                         | `AdminService.createDataset`                                              | M6 (V03, fallback) |
| E63 | `POST /tira-admin/edit-dataset/{dataset_id}`                     | `AdminService.updateDataset`                                              | M7 (V05, fallback) |
| E64 | `POST /tira-admin/upload-dataset/{task_id}/{dataset_id}/{type}`  | `AdminService.uploadDatasetFile`                                          | M8 (fallback)      |
| E65 | `GET /tira-admin/delete-dataset/{dataset_id}`                    | `AdminService.deleteDataset`                                              | M9 (V06, fallback) |
| E66 | `GET /data-download/{type}/{input_type}/{dataset_id}.zip` (link) | `AdminService.getDatasetDownloadUrl`                                      | M10 (fallback)     |

## TIREx and systems

| ID      | Legacy endpoint                                     | New frontend (legacy source)                                                                                                                              | v1            |
| ------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| E67     | `GET /api/tirex-snippet?component=`                 | `DataSource.getIrComponentSnippet`                                                                                                                        | T2 (V28)      |
| E68     | `GET /api/tirex-components`                         | `DataSource.listIrComponents`                                                                                                                             | T1 (V27)      |
| E69–E71 | `/v1/tirex/topics/…`, `/runs-by-uuid/…`, `/topic/…` | **not used**: the old frontend calls paths the backend does not have (M1); its `RunPage` is dead code, and `/v1/tirex/runs/{uuid}` only returns mock data | –             |
| E72     | `GET /v1/systems/all`                               | `DataSource.listSystems`                                                                                                                                  | Y1 (fallback) |
| E73     | `GET /v1/systems/{team}/{system}`                   | `DataSource.getSystem`                                                                                                                                    | Y2 (fallback) |

## Search

The old frontend has no search over everything, and the legacy API no endpoint for one.
`SearchService.search` of the legacy source therefore loads the lists of tasks, systems (E72) and
datasets once and searches them in the browser. In v1, Q1 (`GET /v1/search`) replaces that; until the
backend has it (HTTP 404), the v1 source searches its lists in the same way.

## What the new frontend does differently on purpose

The behaviour matches the old frontend, except where the old one was broken (audit §2.2):

- **Mutating GETs** (E15, E24, E25, E27, E28, E35, E40, E43, E44, E45, E65) are only sent on an
  explicit user action and never prefetched or retried.
- **Credentials** of the team's registry (E10) are loaded only when the user reveals them, and are
  masked in the Docker help text; E10's `force-refresh`, which recreates the repository and token
  in a GET, is never sent.
- **Broken calls of the old frontend** work here: editing software (E36 without CSRF, M4), relative
  URLs (M3), unencoded `rename_to` (M6), deleting the wrong upload group (M6), the silent import
  (M7), the malformed logout URLs (M2).
- **Publishing and blinding** (E24, E25) change the run and all its evaluations. The backend changes
  one run ID only, and the leaderboard shows evaluations. Both are offered to TIRA admins only, like
  in the old frontend; the backend refuses organizers.
- **Several evaluations of a run**: tables show the scores of the newest one (E20 and E21 have a row
  for each).
- **Editing a task** (E61) replaces its list of teams. The form therefore reads the task again before
  saving and keeps teams that registered meanwhile, and the configured aggregated results.
- **Submission settings** of a task (`submission_tabs`, `upload_form_fields`, `hide_upload_via_cli` in
  E6/E7) become `Task.submissionOptions` (`adapters/legacy/submission-options.ts`), which the submit
  wizard and the Submissions pages follow. The old frontend applied `hide_upload_via_cli` to the
  simplified upload only; here it hides the upload with the client everywhere. A task with both upload
  tabs gets the one with upload groups.
- **Contradictory reviews** (no errors and an error flag) are refused before E26 is sent, because
  the backend builds its check but never returns it.
- **Cross-team access** (audit S2): `stopJob` only stops jobs listed for the team, `getSoftware`
  treats software of another team as not found, and `registerTeam` refuses guests (S6).
- **Errors** are always a `DataSourceError` with a kind (`forbidden` for HTTP 405, `unauthorized`
  for the login page, `server` with the backend's message for `status: 1`), instead of the old
  frontend's mix of thrown envelopes and silent failures.

## Backend routes the old frontend does not use

Listed in §4 of the audit (`/api/evaluation/…`, `/api/list-runs/…`, `/tira-admin/delete-task/…`,
the worker endpoints, …). The new frontend does not use them either.
