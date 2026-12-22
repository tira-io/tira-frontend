# Proposal: v1 software, upload groups, jobs and imports of a team

The target specification has `GET /v1/tasks/{taskId}/submissions` (V25),
`POST /v1/tasks/{taskId}/submissions` (V26) and `GET /v1/users/{userId}/submissions` (V32). None
of them is implemented, V25/V26 only know `type=repository` (`V1RepoSubmission`), V26's `import`
branch has no fields, and V32 has no response schema. What a team does with its software after the
submit wizard needs more, so these endpoints are **proposals**. They follow the conventions of
`v1-submission-api-proposal.md` (session cookie plus `X-CSRFToken` for writes, problem+json
errors, camelCase JSON, 202 for asynchronous work), reuse its P3 (an upload group is a submission
with `type: "upload"`), and are what `v1-software-service.ts` calls. Schemas:
[`software.openapi.yml`](software.openapi.yml).

| #   | Endpoint                                                        | Replaces (E..)                | Request                                                                                                                                             | Success                                                                                                                                                 |
| --- | --------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | `GET /v1/tasks/{taskId}/submissions` (V25, extended)            | E13                           | `?filter[teamId]=…&filter[type]=docker\|repository\|upload`                                                                                         | 200 `TeamSubmission[]`; 204 if none; 403 if not a member                                                                                                |
| S2  | `GET /v1/tasks/{taskId}/resources`                              | E13 (`resources`)             | –                                                                                                                                                   | 200 `{ resources: { id, label, cores?, ramGb?, gpus? }[] }`                                                                                             |
| S3  | `GET /v1/tasks/{taskId}/submissions/{submissionId}`             | E38, E47                      | –                                                                                                                                                   | 200 `TeamSubmission`; 404 if unknown or another team's                                                                                                  |
| S4  | `POST /v1/tasks/{taskId}/submissions` (V26)                     | E34                           | `{ action: "create", submission: { type: "docker", visibility, teamId, image, command, inputSubmissionIds, huggingFaceModels } }`                   | 201 `TeamSubmission`; 422 if the image or a model is not available (nothing is created)                                                                 |
| S5  | `PATCH /v1/tasks/{taskId}/submissions/{submissionId}`           | E36, E37                      | any of `{ displayName, description, paperUrl, reRanker, reRankingInput, metadata }`; absent keys are kept                                           | 200 `TeamSubmission`                                                                                                                                    |
| S6  | `DELETE /v1/tasks/{taskId}/submissions/{submissionId}`          | E35, E45                      | –                                                                                                                                                   | 204; deletes a software with its runs (409 if one was reviewed as valid), keeps the runs of an upload group; an imported submission only loses its copy |
| S7  | `POST /v1/tasks/{taskId}/submissions/{submissionId}/executions` | E39                           | `{ datasetId, resources, reRankingDatasetId?, environment?, mounts? }`; multipart (`execution` + files `mounts[<name>]`) if a mount is a ZIP upload | 202 `{ jobId }`; 422 if a declared variable or mount is missing                                                                                         |
| S8  | `GET /v1/tasks/{taskId}/teams/{teamId}/registry`                | E10 (without credentials)     | –                                                                                                                                                   | 200 `{ images: { name, createdAt?, size? }[], lastRefresh?, nextRefresh?, help?, irTask }`                                                              |
| S9  | `POST /v1/tasks/{taskId}/teams/{teamId}/registry/refresh`       | E11                           | –                                                                                                                                                   | 200 like S8; 429 if refreshed less than a minute ago                                                                                                    |
| S10 | `GET /v1/teams/{teamId}/registry/credentials`                   | E10/E11 (`docker_registry_*`) | – (called only when the user reveals them)                                                                                                          | 200 `{ user, password }`, `Cache-Control: no-store`; 404 if the team has no registry                                                                    |
| S11 | `GET /v1/tasks/{taskId}/reranking-datasets`                     | E14                           | –                                                                                                                                                   | 200 `{ datasets: { id, name, sourceDatasetId? }[] }`; public                                                                                            |
| S12 | `POST /v1/tasks/{taskId}/submissions` (V26)                     | E16                           | `{ action: "create", submission: { type: "repository", visibility, teamId, owner } }`                                                               | 201 `{ type: "repository", url, owner }`                                                                                                                |
| S13 | `GET /v1/tasks/{taskId}/teams/{teamId}/jobs`                    | E12                           | –                                                                                                                                                   | 200 `{ jobs: { id, softwareName?, datasetId?, state?, startedAt?, output? }[] }`                                                                        |
| S14 | `DELETE /v1/tasks/{taskId}/teams/{teamId}/jobs/{jobId}`         | E40                           | –                                                                                                                                                   | 202 (the worker stops it); 404 if it is not a job of the team                                                                                           |
| S15 | `GET /v1/users/{userId}/submissions` (V32, schema added)        | E42                           | `?filter[teamId]=…`                                                                                                                                 | 200 `{ id, type, displayName, taskId }[]`; 204 if none                                                                                                  |
| S16 | `POST /v1/tasks/{taskId}/submissions` (V26)                     | E43                           | `{ action: "import", teamId, submission: { id, type: "docker"\|"upload" } }`                                                                        | 201 `TeamSubmission` (the copy, `imported: true`)                                                                                                       |

`TeamSubmission` is the domain model as JSON:
`{ id, type, taskId, teamId, visibility, displayName, description?, paperUrl?, imported, image?, tiraImage?, publicImage?, command?, reRanker?, reRankingInput?, inputSubmissionIds?, huggingFaceModels?, environmentVariables?, mounts?, workflowConfiguration?, renameTo?, metadata? }`.
`type` is `docker` for an image the team pushed, `repository` for software that a GitHub Action
built from the team's repository (code submissions), and `upload` for an upload group.
`paperUrl` is an http(s) URL or absent. `environmentVariables` and `mounts` are the names the team
fills in for each run; `workflowConfiguration` holds settings fixed at submission (strings). In
S7, a mount is `{ kind: "empty" }`, `{ kind: "output-of", runId }` or `{ kind: "upload" }` (its
ZIP is the file part `mounts[<URL-encoded name>]`). For a re-ranker, the backend runs on the
`sourceDatasetId` of `reRankingDatasetId` and ignores `datasetId`. `startedAt` of a job is
ISO 8601 in v1 (legacy states it as `01.05. at 10:11:12`).

## Why not copy the legacy behaviour

- **Credentials (audit S1).** E10 and E11 have no permission check and return the registry token
  of any team to anyone; it is also embedded in `docker_software_help`. S8/S9 never contain it,
  and S10 is the only source: members only, `Cache-Control: no-store`, nothing logs it. The
  frontend calls S10 only when the user reveals the credentials
  (`SoftwareService.getRegistryCredentials`). The help text refers to the credentials instead of
  containing them.
- **Ownership (audit S2).** E36 edits, E38 reads and E39 runs any team's software, and E40 stops
  any job given its UUID, because they only check the `vm_id` in the path. Every S-endpoint
  resolves the submission or job together with the task and the team and answers 404 otherwise;
  S1/S13/S15 answer 403 for a team the user is not a member of.
- **State changes by GET (audit S3).** E35 (delete software), E40 (stop job), E43 (import) and
  E45 (delete group) are GETs, so an `<img>` on any page can trigger them. Here they are
  `DELETE`/`POST` with the CSRF token. E10's `?force-refresh=true`, which recreates the team's
  repository and token through a GET, has no counterpart: recreating credentials would be its own
  `POST` if it is needed at all.
- **Synchronous downloads (audit S8).** E34 mounts Hugging Face models while it answers, and E41
  downloads them inside a GET. S4 accepts only models that were made available before (P5 of the
  submit wizard, 202); an unavailable model is a 422 and nothing is created. Legacy creates the
  software first and then answers `status: 1`, so the user does not know it exists.
- **Broken CSRF and erased metadata (audit M4).** The old frontend sends `X-CSRFToken: undefined`
  to E36/E37, and E37 replaces the stored upload metadata with NULL when `upload_metadata` is
  missing. S5 is a `PATCH`: absent keys keep their value.
- **Upload groups (audit M6).** The old frontend deletes `this.tab` instead of the group it was
  given, and E45 reports its failures as `status: 0` with a "Failed…" message and silently
  succeeds for unknown groups. S6 deletes the group in the path, answers 404 for unknown ones and
  real status codes for failures.
- **Silent no-ops.** E37 and E45 filter by the task in the path, so they do nothing for an
  imported group (which keeps its original task) and still answer success. S5/S6 work on the
  team's submission in the task, imported or not.
- **Shapes.** E13 lists only ID and name, so the legacy client needs one E38 request per
  software; S1 returns the whole `TeamSubmission`. Legacy IDs are numbers, upload inputs are
  written `upload-<id>`, and only the first input of a pipeline has an ID (`previous_stages` are
  names); `inputSubmissionIds` lists all inputs by ID. Job details are the stored JSON of the
  worker with placeholders (`software...`, `started_at: "pending"`, `"01.05. at 10:11:12"` without
  a year); S13 returns typed fields and ISO times. E39 takes the run inputs as multipart fields
  with JSON text (`forward_environment_variable`, `mount_config` with `EMPTY_DIR`,
  `UPLOAD_DIRECTORY` and `OUTPUT_OF_OTHER_EXECUTION`) and requires the client to put the source
  dataset of the re-ranking dataset into the path; S7 takes typed fields and derives the dataset.
- **Feedback.** E43 is called by the old frontend without reading the answer, and its errors are
  `{ status: 1 }` without a message, like E42's. S15/S16 answer with problem+json.

## Open points for the backend

- **Team in the body.** S4, S12 and S16 send `teamId`, because a user can be in several teams.
  P3 of the submit wizard (`createUploadGroup`) should get it too.
- **`repository` vs. code software.** V26 creates the repository (`type: "repository"`, S12),
  and S1 lists the software built from it with the same type. If the backend wants to keep the two
  apart, a separate `type: "code"` would be clearer.
- **Run inputs.** S7 must check the variables and mounts the software declares and answer 422
  for missing ones, as E39 does with `status: 1`. Values of variables are secrets of the team
  and must not be logged.
- **Deleted submissions.** E38 and E47 also return deleted software and groups; S3 must answer 404
  for them.
