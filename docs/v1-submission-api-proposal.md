# Proposal: v1 endpoints for the submit wizard

The target specification (`new_merged_tira_specification.yml`) has `GET /v1/user` and
`POST /v1/tasks/{taskId}/submissions` (V26). V26 is not implemented in the backend and only knows
`type=repository`. The submit wizard needs more, so these endpoints are **proposals**. They follow
the conventions of the existing v1 operations (`bearerAuth`, problem+json errors, ULID-style ids,
`action` discriminator) and are what `v1-submission-service.ts` calls. Nothing here exists in the
backend yet.

| #   | Endpoint                                             | Replaces | Request                                                                                             | Success                               |
| --- | ---------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------- | ------------------------------------- |
| P1  | `GET /v1/tasks/{taskId}/teams`                       | E7, E3   | –                                                                                                   | 200 `{ teams: string[] }`; 401 guest  |
| P2  | `POST /v1/user/tokens`                               | E15      | –                                                                                                   | 201 `{ token }`                       |
| P3  | `POST /v1/tasks/{taskId}/submissions` (V26)          | E44, E37 | `{ action: "create", teamId, submission: { type: "upload", visibility, displayName?, renameTo? } }` | 201 `{ id, displayName?, renameTo? }` |
| P4  | `POST /v1/tasks/{taskId}/submissions/{id}/runs`      | E46      | multipart: `datasetId`, `file`, `displayName?`, `description?`, `metadata?` (JSON string)           | 202, evaluation is enqueued           |
| P5  | `POST /v1/tasks/{taskId}/models`                     | E41      | `{ source: "huggingface", name: "organization/model-name" }`                                        | 202, download runs in the background  |
| P6  | `GET /v1/tasks/{taskId}/templates/github-action.zip` | E48      | –                                                                                                   | 200 ZIP; 401 guest                    |
| P7  | `submissionOptions` in `GET /v1/tasks[/{taskId}]`    | E6, E7   | –                                                                                                   | see below; absent: nothing configured |

**P7** tells the wizard and the Submissions pages how the organizers accept submissions, instead of
the legacy fields `submission_tabs`, `upload_form_fields` and `hide_upload_via_cli`, which name parts
of the old user interface. Every property is optional:

```json
{
	"channels": ["code", "docker", "runs", "models"],
	"runUpload": "grouped | described",
	"runFields": [
		{
			"name": "run_id",
			"label": "Run ID",
			"type": "text | textarea | number | url | email | select",
			"options": [{ "value": "1", "label": "1 (High)" }],
			"required": true,
			"minLength": 3,
			"maxLength": 19
		}
	],
	"uploadOnWebsiteOnly": false
}
```

`grouped` keeps the runs of an approach in an upload group (legacy tab `upload-submission`),
`described` asks for `runFields` with every run (`upload-submission-simplified`). The backend checks
the same rules in P3–P5 and answers 403 for a channel the task does not accept and 422 for a missing
answer; legacy checks neither, the limits only existed in the old form.

## Why not copy the legacy behaviour

- **P2** is a `POST`: the legacy `GET /api/token/{vm_id}` creates the key on first call, stores it
  per team (members share the key of whoever called first) and may create it for another member.
  A token per user fixes that.
- **P3** merges "create group" and "name it": legacy needs `GET .../add_software/upload` and then
  a CSRF-protected `POST .../save_software/upload/{id}`. Two requests can leave an unnamed group.
- **P4** needs a group (P3). For a run described on its own, `v1-submission-service.ts` creates one
  named like the run first; legacy does so for the upload ID `new-submission`.
- **P4** answers 202 instead of legacy's `started_evaluation: false` while the evaluation starts.
- **P5** answers 202: legacy downloads the model synchronously inside a `GET` (minutes, disk and
  DoS risk). The wizard then cannot tell whether the model is available; a status field on a later
  `GET /v1/tasks/{taskId}/models/{id}` would be needed if it must.
- **P6** requires sign-in: legacy serves the template for any `vm_id`/`task_id` without a check.
- **P1** is needed because `GET /v1/user` only returns `{ username, groups }`; the teams for a task
  have no v1 source yet (`/v1/users/{userId}` is an empty path item). It returns every team the
  user may submit as, so the Submit button can offer "Submit as …" for several. The backend
  decides, not the frontend: on a task without `require_groups`/`restrict_groups`, the list
  includes the user's `<username>-default` team; an empty list means the user has to register.
  This also fixes a legacy flaw: there, a registration on an open task adds its team to
  `allowed_task_teams`, after which `require_registration` refuses the default teams the old
  frontend still offers (HTTP 405).

## Open points for the backend

- P3: is an upload group a "submission" (as V26's `x-replaces` suggests) or its own resource?
- P4: where is the run id for polling its evaluation returned?

# Proposal: signing in without Disraptor

In v1, Django no longer trusts the `X-Disraptor-*` headers of a proxy. Discourse stays the source
of accounts, but Django signs users in itself through **DiscourseConnect** (Discourse as "SSO
provider"): Django redirects to `{discourse}/session/sso_provider` with a payload signed with
HMAC-SHA256, Discourse returns the user (username, name, avatar, groups, admin) to a Django
callback, and Django sets its own session cookie. The shared secret stays in Django; the frontend
only links to A1 and never handles a token. `v1-session-service.ts` calls these endpoints.

| #   | Endpoint                        | Request              | Success                                                                                                |
| --- | ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------ |
| A1  | `GET /v1/auth/login?next=<url>` | –                    | 302 to Discourse; after the callback 302 to `next`                                                     |
| A2  | `POST /v1/auth/logout`          | header `X-CSRFToken` | 204; 401 if the session had ended                                                                      |
| A3  | `GET /v1/user` (V31, extended)  | session cookie       | 200 `{ username, displayName?, avatarUrl?, admin, teams: string[], organizerOf: string[] }`; 401 guest |
| A4  | `GET /v1/auth/csrf`             | –                    | 200 `{ csrfToken }` (Django `get_token`), also for guests; `Cache-Control: no-store`                   |

## Rules the frontend relies on

- **Cookies:** the session cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, host-only. The
  frontend never reads a cookie: it gets the CSRF token from A4 and sends it as `X-CSRFToken` with
  every request that is not a GET. If Django refuses it (403 "CSRF Failed"), the frontend loads A4
  again and repeats the request once. Session-authenticated DRF views must enforce CSRF (DRF's
  `SessionAuthentication` does).
- **Roles, not groups:** Django maps the DiscourseConnect groups (`admins`/`tira_reviewer`,
  `tira_vm_<team>`, `tira_org_<org>`) to `admin`, `teams` and `organizerOf`. The frontend never
  parses group names. Groups change only at the next sign-in, so the session should not live for
  months (or Django refreshes them through the Discourse API).
- **Status codes:** 401 for guests, 403 for signed-in users without the right, on every v1
  endpoint. No 302 to a login page and no 405, which `fetch` cannot tell apart from data.
- **Open redirect:** `next` is a path, or an absolute URL whose origin is on an allowlist
  (`url_has_allowed_host_and_scheme`).
- **CLI and GitHub Actions** keep using bearer tokens (P2); they never use the session.

## If the API is on another origin of the same site (`www.tira.io` for `app.tira.io`)

This is the production setup: the frontend is static files on its own subdomain. The browser
treats it as same-site, so the `SameSite=Lax` session cookie is sent (`credentials: "include"`) and
third-party cookie blocking does not apply. The backend then needs:

- CORS (`django-cors-headers`): `CORS_ALLOWED_ORIGINS = ["https://app.tira.io"]` (exact, never a
  regex for `*.tira.io` and never a reflected origin), `CORS_ALLOW_CREDENTIALS = True`,
  `x-csrftoken` in `CORS_ALLOW_HEADERS`, `CORS_EXPOSE_HEADERS = ["x-request-id"]`. Preflight
  (`OPTIONS`) requests must reach the CORS middleware without a session.
- `CSRF_TRUSTED_ORIGINS = ["https://app.tira.io"]`: over HTTPS, Django compares the `Origin` header
  of every unsafe request with it.
- No `CSRF_COOKIE_DOMAIN`. A4 replaces reading the cookie, so the cookie stays host-only and is not
  shared with every subdomain (and no duplicate `csrftoken` cookies break CSRF during migration).

SameSite does not protect against other subdomains of tira.io (they are the same site), so the CSRF
token and the exact origin checks stay mandatory. On a different site altogether (e.g. GitHub
Pages), browsers block the cookies as third-party; that would need token-based sign-in instead.
