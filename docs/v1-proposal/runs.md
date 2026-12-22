# Proposal: v1 runs and reviews

The target specification has the paths for runs, `GET/PATCH/DELETE /v1/runs/{runId}` (V13–V15),
`GET/PATCH /v1/runs/{runId}/review` (V16, V17) and `GET /v1/tasks/{taskId}/evaluations` (V22), but
no request or response schemas. V13, V16 and V22 are admin-only, V14 and V17 are not implemented,
and V14/V15 carry copy-pasted summaries ("Updates the specified organizer"). The runs list, the
review dialog and the run actions need more, so these endpoints are **proposals**. They follow the
conventions of `v1-submission-api-proposal.md` (session cookie plus `X-CSRFToken` for writes,
problem+json errors, camelCase JSON, 202 for asynchronous work) and are what `v1-run-service.ts`
calls. Schemas: [`runs.openapi.yml`](runs.openapi.yml).

| #   | Endpoint                                                           | Replaces (E..)               | Request                                                                                                       | Success                                                                    |
| --- | ------------------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| R1  | `GET /v1/tasks/{taskId}/evaluations` (V22)                         | E21 (E20)                    | `filter[vmId]=team` and one of `filter[softwareId]`, `filter[uploadGroupId]`, `filter[submissionType]=upload` | 200 `{ measures: Measure[], runs: TeamRun[] }`; 204 if none                |
| R2  | `GET /v1/runs/{runId}/evaluations`                                 | E22                          | –                                                                                                             | 200 `{ evaluations: { runId, createdAt? }[] }`, oldest first               |
| R3  | `POST /v1/runs/{runId}/evaluations`                                | E27                          | –                                                                                                             | 202 `{ jobId? }`; 409 if six evaluations exist                             |
| R4  | `GET /v1/runs/{runId}/review` (V16)                                | E23                          | –                                                                                                             | 200 `RunReview`                                                            |
| R5  | `GET /v1/runs/{runId}/output`                                      | E23                          | –                                                                                                             | 200 `{ files: string[], stdout?, stderr?, tiraLog?, runtime }`             |
| R6  | `PATCH /v1/runs/{runId}/review` (V17)                              | E26                          | `application/merge-patch+json` `{ noErrors, invalidOutput, hasErrorOutput, otherErrors, comment }`            | 200 `RunReview`; 422 if contradictory                                      |
| R7  | `PATCH /v1/runs/{runId}` (V14)                                     | E24, E25                     | `application/merge-patch+json` `{ published? , blinded? }`                                                    | 204; 409 if the state forbids it                                           |
| R8  | `DELETE /v1/runs/{runId}` (V15)                                    | E28                          | –                                                                                                             | 204; 409 if published or reviewed as valid                                 |
| R9  | `GET /v1/runs/{runId}/reproduction`                                | E29                          | –                                                                                                             | 200 `{ description?, commands: { id, command }[], bibtex? }`               |
| R10 | `GET /v1/runs/{runId}/metadata/{name}`                             | E30                          | –                                                                                                             | 200 `{ fields: object, raw: string }`; 404 if the run has no such document |
| R11 | `GET /v1/tasks/{taskId}/comparisons/{runId}/{otherRunId}?depth=10` | E33                          | –                                                                                                             | 200 `text/html` (only linked by the frontend)                              |
| R12 | `GET /v1/tasks/{taskId}/evaluations` (R1 for reviewers)            | E20 (`show_only_unreviewed`) | `filter[datasetId]` and `filter[reviewState]=unreviewed`, without `filter[vmId]`                              | 200 `{ measures, runs: TeamRun[] }` of every team; 204 if none             |

`TeamRun` is the domain model as JSON: `{ runId, datasetId, team: { id, name, url? }, approach?,
submission: "software" | "upload", review: "valid" | "invalid" | "unreviewed", published, blinded,
ownedByViewer, scores: { [measureKey]: number }, links: { download?, results?, serp?, code? },
reviewComment?, metadataNames: string[] }`: `links.results` is the download of the newest
evaluation (legacy `link_results_download`), `reviewComment` what the reviewer wrote (legacy
`review_comment`, only for uploads), and `metadataNames` the `ir_metadata` documents R10 can load
(legacy `valid_formats.ir_metadata`). `Measure`
is `{ key, label, better: "higher" | "lower" }`. `RunReview` is `{ state, noErrors, missingOutput,
extraneousOutput, invalidOutput, hasErrorOutput, otherErrors, comment, published, blinded,
reviewer?, reviewedAt? }` (`reviewedAt` ISO 8601).

Who may call what (401 for guests, 403 for signed-in users without the right, 404 for runs the
viewer may not know of):

| Action                       | Team of the run                                | Organizers of the task | Admins |
| ---------------------------- | ---------------------------------------------- | ---------------------- | ------ |
| R1, R2, R4, R9, R10 (read)   | yes                                            | yes                    | yes    |
| R5 output                    | yes, unless blinded on confidential data       | yes                    | yes    |
| R3 evaluate, R8 delete       | yes                                            | yes                    | yes    |
| R7 `published`               | no                                             | yes                    | yes    |
| R7 `blinded`, R6 review      | no                                             | yes                    | yes    |
| R9, R10 of other teams' runs | if published and not blinded (also for guests) | yes                    | yes    |
| R11                          | if both runs are its own or public             | yes                    | yes    |
| R12 (runs of every team)     | no                                             | yes                    | yes    |

## Why not copy the legacy behaviour

- **Runs are bound to their team (S2).** Legacy paths carry a `vm_id`, but `run_exists`,
  `update_review` and `delete_run` look the run up by `run_id` only, so any signed-in user can
  publish, re-evaluate or delete another team's run through their own `<user>-default` VM. In v1
  the run ID alone identifies the run (it is unique already), and the backend checks the viewer
  against the run's own team and task. There is no `vm_id` in the path to borrow.
- **No state changes through `GET` (S3).** Publish, blind, evaluate and delete are `GET` in legacy
  and can be triggered cross-site by an `<img>`. R3, R6–R8 are `POST`/`PATCH`/`DELETE` with the
  CSRF token.
- **403 instead of 405, 401 instead of a login page.** Legacy answers "forbidden" with
  `HttpResponseNotAllowed` and guests with a redirect to an HTML login page, which `fetch` cannot
  tell apart from data.
- **Real status codes.** Legacy reports failures as HTTP 200 with `status: 1`, E27 as 412 with
  "An evaluation is already in progress" (really: more than five evaluations), E28 as 202 with
  "used as an input run" (really: the run is published or valid), and E30 as 500. v1 uses 409 with
  a `detail` that names the real reason, and 404 for a missing metadata document.
- **Publishing is the reviewers' decision.** Legacy E24 accepts it from the team as well, because
  it only checks access to the team; the old frontend never offered it. v1 answers the team with 403.
- **A flag applies to the run and all its evaluations.** A leaderboard row is an _evaluation_ with a
  review of its own, but E24 and E25 change only the run ID they are called with: publishing a run
  leaves its scores unpublished. The old frontend published the evaluation; `legacy-run-service.ts`
  calls E24/E25 for the run and for every evaluation. R7 changes all of them in one transaction, and
  evaluations created later (R3) inherit the flags of their run.
- **Organizers where it makes sense.** In legacy, organizers who are not admins cannot publish
  (E24) or blind (E25) runs of their own task, and E23 gives them the role guest, so they never see
  the output they review. v1 lets them do everything a reviewer needs.
- **One review format.** E23 sends camelCase keys (`noErrors`), the legacy specification documents
  snake_case, and the state (`review_state` in lists) has to be derived from the flags and the
  reviewer. R4 sends `state` and `reviewedAt`; R6 refuses contradictory input with 422 (E26 builds
  that check but never returns it).
- **No placeholders as data.** E23 sends `"hidden"` for output the viewer may not see and `"foo"`
  as the TIRA log; E29 sends "No description is available." and names the commands differently
  per software (`cli_command` vs `tira-run-cli`). R5 leaves hidden fields out, R9 sends a list of
  commands with fixed IDs (`tira-run-export`, `tira-run`, `python`, `docker`).
- **The task filters (E21).** E21 ignores its `task_id` (organizers of any task can list any team,
  and `upload_id=all-uploads` returns the uploads of every task). R1 lists only runs of the task.
  Measures say whether higher is better, so the frontend no longer guesses from the name.
- **Output and review are separate (R4, R5).** The review is small and always visible to those
  who may see the run; the output is large and may be hidden.
- **The comparison is a link the backend checks (R11).** E33 is linked relative to the old
  frontend's origin (M3), shown to everyone but admin-only, writes cache files during a `GET`
  and ignores its `task_id`.

## Open points for the backend

- R7: may organizers publish and blind, as proposed above? Legacy allows only admins, and so the
  frontend shows both actions to admins only (`run-actions.ts`), whatever the data source. Once the
  backend agrees, `runActions` offers them to `viewer.reviewer`.
- R1: should the same response also replace the leaderboard (E20), with `filter[datasetId]`? The
  shape fits; `defaultSort` would have to be added.
- R1: E21 has a row per evaluation; R1 has one per run with the scores of its newest evaluation.
  Do reviewers need older evaluations in the list (R2 lists them)?
- R1: legacy E21 sends the review comment only for uploads. Should R1 send it for every run whose
  review the viewer may see?
- R6 uses `application/merge-patch+json` (RFC 7396). V14/V17 declare `application/json-patch+json`
  without a schema; JSON Patch (RFC 6902) is an array of operations, which is more than a review
  form needs.
- R10: 404 for an unknown run and for a missing document; a problem `type` could tell them apart.
- R3: should the response carry the ID of the evaluation run, so the frontend can poll it?
- R5: the file listing is a tree view as text today (`file-list.txt`, two formats). Should R5 send
  paths?
