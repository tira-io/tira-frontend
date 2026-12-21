# Proposal: v1 endpoints for team registration and claiming anonymous uploads

The target specification (`new_merged_tira_specification.yml`) has
`POST /v1/tasks/{taskId}/registrations` (V24), but without a request schema, admin-only, and with
the task taken from the body; the registration form's options have no v1 source. Anonymous uploads
(the legacy `/v1/anonymous/…` tree, E49–E53) are not in the target specification at all. So these
endpoints are **proposals**, in the style of the existing v1 operations (camelCase JSON,
problem+json errors with real status codes). They are what `v1-registration-service.ts` and
`v1-anonymous-submission-service.ts` call. Nothing here exists in the backend yet; the formal
definition is [registration-and-claims.openapi.yml](registration-and-claims.openapi.yml).

All endpoints act for the user of the session cookie. Every request that is not a `GET` sends the
CSRF token of A4 (`GET /v1/auth/csrf`, see `docs/v1-submission-api-proposal.md`) as `X-CSRFToken`.
Guests get 401, signed-in users without the right 403, never a redirect or a 405.

| #   | Endpoint                                               | Replaces (E..) | Request                                                                                                                               | Success                                                                                                |
| --- | ------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| G1  | `GET /v1/tasks/{taskId}/registration-options`          | E8 (+ E7)      | –                                                                                                                                     | 200 `{ restricted, teamNames: string[] }`; 403 registration closed                                     |
| G2  | `POST /v1/tasks/{taskId}/registrations` (V24)          | E9             | `{ teamName, email, affiliation, country, employment, participation, instructorName, instructorEmail, questions, members: string[] }` | 201 `{ uri, registration: { id, teamId, inviteUrl?, teamUrl? }, teamIds: string[] }`; 409 name taken   |
| C1  | `GET /v1/anonymous-uploads/{uploadId}`                 | E49            | –                                                                                                                                     | 200 `{ id, datasetId, taskId, createdAt, metadataNames: string[], hasNotebook, gitRepository? }`; 404  |
| C2  | `GET /v1/anonymous-uploads/{uploadId}/metadata/{name}` | E51            | –                                                                                                                                     | 200 `{ metadata: object, rawMetadata: string }`; 404 unknown upload or document                        |
| C3  | `POST /v1/anonymous-uploads/{uploadId}/claims`         | E50            | `{ teamId, uploadGroupId }` or `{ teamId, uploadGroup: { name, description, paperUrl? } }`                                            | 201 `{ uploadGroupId, runId }`; 403 not a member; 404; 409 already claimed; 422 fails the format check |
| C4  | `GET /v1/anonymous-uploads/{uploadId}/files.zip`       | E52            | –                                                                                                                                     | 200 `application/zip`, no side effects; 404                                                            |
| C5  | `GET /v1/anonymous-uploads/{uploadId}/notebook.html`   | E53            | –                                                                                                                                     | 200 sanitized HTML with `Content-Security-Policy: sandbox`, or 302 to a sandboxed origin; 404 if none  |

Notes on the fields:

- **G1** decides in the backend what the old form decided from `restrict_groups`: on a task that
  restricts team names (`restricted: true`), `teamNames` are the allowed names nobody has
  registered yet, and an empty list means no name is left; on other tasks (`restricted: false`) any
  free name can be entered. If the organizers closed registration, G1 answers 403, so the form can
  say so instead of offering an empty select.
- **G2** takes the task from the path (V24 ignores it today). `teamName` is what the user typed; the
  backend turns it into the team ID (slug) and returns it as `registration.teamId`, so the client
  never re-implements the slug rules. `teamIds` are all teams of the user for the task after the
  registration (legacy only returns the new one). `members` are usernames or free-text lines, one
  per member (legacy: one string with line breaks). `inviteUrl` and `teamUrl` are absolute http(s)
  URLs. 409 problem+json if the slug is taken (also as `tira_vm_<slug>` or `vm_<slug>` in
  Discourse), 422 for invalid fields, 403 if a restricted task does not allow the name.
- **C1** `createdAt` is an ISO 8601 date or date-time; `metadataNames` are the valid `ir_metadata`
  documents (legacy `available_metadata`); `gitRepository` is an http(s) URL. `taskId` saves the
  claim page the dataset lookup the old frontend does.
- **C3** names the team in the body; the backend checks that the user is a member (or an admin).
  `uploadGroupId` is always a string (legacy: the sent string or a new group's number).

## Why not copy the legacy behaviour

- **S6, guests can register (E9):** `add_registration` has no login check, so a guest's request
  creates a registration with `initial_owner = NULL` and a Discourse group without owner. G2
  requires a session (401) and makes the user the team's owner. The legacy adapter refuses guests
  itself (it asks `/api/role` first), but only the backend can enforce it.
- **S7, claiming overwrites team data (E50):** without `upload_group`, `claim_submission` calls
  `VirtualMachine.objects.update_or_create(vm_id=…, defaults={user_password, host, ip, ssh, rdp})`,
  which resets an existing team's VM record to placeholders on every claim into a new group. C3 must
  only create a missing team record (`get_or_create`) and never touch an existing one. It also
  refuses a second claim of the same upload (409) instead of adding the run again.
- **M5, the dead `vm` placeholder (E9):** the old frontend sends the literal `vm` as `vm_id`, which
  the backend ignores. G2 has no such segment; C3 moves the team from the path into the body, where
  it is checked against the session.
- **Possible stored XSS (E53):** the notebook is user-provided HTML rendered by nbconvert and served
  as `text/html` on the API's origin, where the session cookie and the CSRF token live. A script in
  a crafted notebook runs as TIRA. C5 must either serve it from a separate, cookieless origin (e.g.
  `https://usercontent.tira.io`, reached by a 302 with a short-lived signed URL) or send it with
  `Content-Security-Policy: sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'`
  (no `allow-scripts`, no `allow-same-origin`, so the page gets an opaque origin) plus
  `X-Content-Type-Options: nosniff`, and sanitize it (no scripts, no event handlers, no forms).
  The frontend opens it in a new tab with `rel="noopener noreferrer"`, never in an iframe.
- **500 instead of 404 (E49, E51):** an unknown upload is HTTP 500 with a JSON string sent as
  `text/html`. The legacy adapter has to match the message ("does not exist"). C1 and C2 answer 404
  problem+json, so "unknown" and "broken" can be told apart.
- **A GET with side effects (E52):** the download writes `<uuid>.zip` into the process' working
  directory (never deleted), uploads it to S3 and stores a mirrored resource. C4 streams the archive
  (created once at upload time) without writing anything.
- **E50 accepts GET** and then fails with 500; C3 is `POST` only. **E50's `status` is `"0"`**, a
  string; v1 has no envelope.
- **The secret is in the URL.** The upload ID grants the claim, so it is a capability URL. C1–C5
  keep it in the path (the CLI prints such links), but the backend must not log it in access logs
  (or log a hash), send `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and
  `X-Robots-Tag: noindex`, and rate-limit failed lookups (404) per client to prevent enumeration.

## Open points

- G1: should an organizer see the registration options of a closed task (to test the form)?
- G2: may `members` be TIRA usernames that are invited automatically, or stay free text for the
  organizers, as in legacy?
- G2: should a registration on an open task still add the team to `allowed_task_teams`? Legacy does,
  which later locks out the `<username>-default` teams of a task with `require_registration` (see
  `adapters/shared/submit-access.ts`).
- C3: is a claimed upload removed from the anonymous uploads (C1 → 404 afterwards), or kept for the
  ZIP link the CLI printed?
- C3: who may claim when the team is not registered for the task: should C3 register it, or answer
  403 like the old page, which sends unregistered users to the registration first?
- C5: sandboxed same-origin response or a separate origin? A separate origin is safer (no shared
  cookies at all) but needs its own deployment; the model's `hasNotebook` would then be replaced by
  a `notebookUrl` returned by C1.
- Expiry: anonymous uploads never expire in legacy. Should unclaimed uploads be deleted after a
  while?
