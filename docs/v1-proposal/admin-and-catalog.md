# Proposal: v1 leaderboard, public systems and the Admin area

Three parts of the frontend still read legacy endpoints in the v1 source, because the target
specification has no usable operation for them:

- the **leaderboard** (`v1-data-source.ts`, `getLeaderboard`: E20);
- the **public systems** (`listSystems`, `getSystem`: E72, E73, plain Django views below `/v1`);
- the **Admin area** of a task (`v1-admin-service.ts` delegates to the legacy admin service: E7,
  E17, E54–E66).

These proposals close the gap. Until the backend implements them, those v1 adapters keep their
documented legacy fallbacks; each proposal names the method that switches to it. Conventions as in
[`v1-submission-api-proposal.md`](../v1-submission-api-proposal.md): session cookie plus
`X-CSRFToken` for writes, problem+json errors with real status codes, camelCase JSON (the domain
model of `src/lib/data/model.ts`), 202 for asynchronous work, cursor pagination for lists.
Schemas: [`admin-and-catalog.openapi.yml`](admin-and-catalog.openapi.yml).

## Leaderboard and systems

| #   | Endpoint                                   | Replaces | Request                                   | Success                                                                  | Switches         |
| --- | ------------------------------------------ | -------- | ----------------------------------------- | ------------------------------------------------------------------------ | ---------------- |
| L1  | `GET /v1/tasks/{taskId}/evaluations` (V22) | E20      | `filter[datasetId]` (+ R1's team filters) | 200 `Leaderboard` `{ datasetId, measures, defaultSort?, entries }`; 204  | `getLeaderboard` |
| Y1  | `GET /v1/systems`                          | E72      | cursor pagination, `filter[taskId]`       | 200 `System[]` `{ team, name, kind, taskIds }`; 204 when empty           | `listSystems`    |
| Y2  | `GET /v1/systems/{team}/{name}`            | E73      | –                                         | 200 `SystemDetails`; 404 unknown or not public (also for upload systems) | `getSystem`      |

- **L1** is R1 of [`runs.md`](runs.md) with `filter[datasetId]` instead of a team: one operation
  for the leaderboard and a team's runs. It applies the visibility rules in the backend: guests see
  published, unblinded runs on public leaderboards; teams also their own unblinded runs; organizers
  and admins everything. Legacy E20 returns `context.evaluations` unfiltered next to the filtered
  `runs` (audit S4); L1 has no such second copy. `defaultSort` is the organizers' choice; legacy
  only sends the first measure descending.
- **Y1** replaces `/v1/systems/all` and its duplicate `/v1/systems/`; it is paginated (the legacy
  list is about 750 kB). **Y2** answers 404 for upload systems instead of the placeholder
  `{"foo": "1212"}`, and does not fail with 500 for runs without a review.

## Admin area

| #   | Endpoint                                        | Replaces      | Request                                                | Success                                                                             |
| --- | ----------------------------------------------- | ------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| M1  | `GET /v1/tasks/{taskId}/settings`               | E7            | –                                                      | 200 `TaskSettings`                                                                  |
| M2  | `POST /v1/tasks` (V19, fixed)                   | E60           | `TaskSettings` with `organizerId`                      | 201 `TaskSettings`, `Location`                                                      |
| M3  | `PATCH /v1/tasks/{taskId}/settings`             | E61           | merge-patch of `TaskSettings`                          | 200 `TaskSettings`; 403 if `organizerId` changes to an organizer the user is not in |
| M4  | `GET /v1/tasks/{taskId}/datasets`               | E7 (datasets) | –                                                      | 200 `ManagedDataset[]` (incl. hidden ones)                                          |
| M5  | `GET /v1/datasets/{datasetId}/settings`         | E17           | –                                                      | 200 `DatasetSettings` (evaluator only for organizers)                               |
| M6  | `POST /v1/datasets` (V03)                       | E62           | `{ settings: DatasetSettings, source: DatasetSource }` | 201 `DatasetSettings` (with the final `id`); 202 while a Zenodo import runs         |
| M7  | `PATCH /v1/datasets/{datasetId}/settings` (V05) | E63           | merge-patch of `DatasetSettings`                       | 200; 403 if `taskId` moves to a task the user does not organize                     |
| M8  | `PUT /v1/datasets/{datasetId}/files/{part}`     | E64           | `application/zip` body, `part` = `inputs`/`truths`     | 204                                                                                 |
| M9  | `DELETE /v1/datasets/{datasetId}` (V06)         | E65           | –                                                      | 204 (soft delete; runs are kept)                                                    |
| M10 | `GET /v1/datasets/{datasetId}/files/{part}.zip` | E66           | –                                                      | 200 ZIP; 403 for confidential data of others                                        |
| M11 | `GET /v1/tasks/{taskId}/review-status`          | E54           | –                                                      | 200 `MissingReviews[]`                                                              |
| M12 | `GET /v1/tasks/{taskId}/teams`                  | E55           | `?include=reviewCounts`                                | 200 `RegisteredTeam[]`                                                              |
| M13 | `GET /v1/tasks/{taskId}/software-statistics`    | E56, E57      | –                                                      | 200 `{ teams: TeamSoftware[], executions: SoftwareExecution[] }`                    |
| M14 | `GET /v1/tasks/{taskId}/jobs`                   | E59           | –                                                      | 200 `RunningJob[]`                                                                  |
| M15 | `GET /v1/workers`                               | E58           | –                                                      | 200 `Worker[]` (admins only)                                                        |

Note that M12 and P1 of the submission proposal share the path `GET /v1/tasks/{taskId}/teams`: for
participants it returns the teams they can submit as (`{ teams: string[] }`), for organizers with
`include=reviewCounts` the registered teams. If that is too clever for the backend, M12 becomes
`GET /v1/tasks/{taskId}/registrations` (V23), which the target specification already has.

## Why not copy the legacy behaviour

- **Organizers vs. admins:** E56 and E57 are admin-only, while E54, E55 and E59 allow organizers
  of the task. M13 allows organizers too; only M15 (workers serve all tasks) stays admin-only.
- **Authorization of moved resources:** E61 accepts any `organizer` in the body (a task can be
  moved to another organizer) and E63 any `task` (audit E61/E63). M3 and M7 check both ends.
- **No mutating GETs:** E65 soft-deletes through a `GET` (S3); M9 is `DELETE`.
- **No placeholder segments:** E58/E59 carry a `vm_id` the backend ignores (`admin`, M5); M14/M15
  have none.
- **No double-encoded JSON:** E60/E61 return the task as a JSON string in `context`; E58 returns
  `queues`/`total` as strings. M1–M3 and M15 return objects.
- **Real status codes:** missing fields in E60 are a 500 (`KeyError`); M2 answers 422 with the
  invalid fields in the problem's `errors`.
- **SSRF:** E62 checks Zenodo URLs with a substring test; M6 must parse the URL and compare the
  host exactly (`zenodo.org`).
- **Data paths:** E64's response leaks a server path; M8 answers 204.
- **Relative and hard-coded URLs:** the old frontend links E64/E66 relatively and hard-codes
  `https://www.tira.io/data-download/…` (M3 of the audit); M10 is resolved against the API URL.

## Open points for the backend

- L1: should the visibility filter be applied server-side for organizers too ("view as participant")?
- M6: should a Zenodo import be a job resource (`GET /v1/jobs/{id}`) the frontend can poll?
- M12 vs. V23: one resource or two?
