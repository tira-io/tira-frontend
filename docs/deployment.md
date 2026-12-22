# Deploying the frontend as a static site

Every build is a folder of static files (`build/`, from `@sveltejs/adapter-static`). There is no
Node server, so nothing in this repository can check a request: **the TIRA backend checks every
request itself, including CSRF**. This page lists what the web server of the frontend and the
backend must do for a production build (`legacy` or `v1`).

## Target setup

```
https://app.tira.io   static files of this build      (any static web server or CDN)
https://www.tira.io   TIRA API (legacy) / Discourse    TIRA_API_URL=https://www.tira.io
```

Both hosts belong to the same _site_ (`tira.io`), so the browser sends the session cookies of
www.tira.io with the frontend's requests (`credentials: "include"`), and third-party cookie blocking
does not apply. A frontend on another site (e.g. `*.github.io`) cannot sign anybody in, so the API
only works from a subdomain of tira.io: `app.tira.io` on a server of its own, or `beta.tira.io` on
GitHub Pages (see below).

| Topic           | How it works                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session         | HttpOnly cookie of www.tira.io (Discourse `_t` for legacy, Django session for v1). The frontend never reads, stores or forwards it.                                          |
| CSRF            | Django checks `X-CSRFToken` and the `Origin` header. The frontend gets the token from a response body (legacy `GET /api/role`, v1 `GET /v1/auth/csrf`), never from a cookie. |
| Request origins | The Content Security Policy (meta tag in every page, `src/csp.ts`) only allows requests to the frontend's own origin and the API.                                            |

## Build

```sh
TIRA_DATA_SOURCE=legacy TIRA_API_URL=https://www.tira.io npm run build
```

- `TIRA_API_URL` must be `https` (plain `http` only for localhost); the build fails otherwise.
- All `TIRA_*` values end up in public JavaScript. Never put a secret into them.
- One build per environment: the API URL is part of the build and of its CSP.

With the repository variable `TIRA_PRODUCTION_BUILD=true`, the `Deploy` workflow also builds the
production variant from the variables of the GitHub environment `production` (`TIRA_DATA_SOURCE`,
`TIRA_API_URL`) and keeps `build/` as the artifact `frontend-production`. Copying it to the server
is up to the TIRA infrastructure.

## GitHub Pages (beta.tira.io)

The `Deploy` workflow publishes every push to `main` on GitHub Pages: the live system, built with
`TIRA_DATA_SOURCE=legacy` and `TIRA_API_URL=https://www.tira.io`, served at the root of
`https://beta.tira.io`. The demo data of `mock-data/` is only used locally and by the tests.

Setting up the domain (once):

1. DNS: a `CNAME` record `beta.tira.io` → `<owner>.github.io`.
2. Settings → Pages: custom domain `beta.tira.io`, then "Enforce HTTPS". Until the domain is set,
   the github.io address serves the site below `/<repository>`, where its links and assets break.
3. On the backend, add `https://beta.tira.io` wherever `https://app.tira.io` appears under
   [Backend](#backend-wwwtiraio): `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and the Discourse
   CORS origins. Until then every API request fails and the pages show their error view.

Limits of GitHub Pages compared with an own server:

- Pages with parameters (`/tasks/…`, `/datasets/…`) come from the fallback `404.html` with HTTP
  status 404. Browsers show them normally; crawlers and uptime checks see a 404.
- No response headers can be set, so `frame-ancestors`, HSTS and the other headers of the nginx
  snippet below are missing. The Content Security Policy of the meta tag still applies, but a meta
  tag cannot forbid other sites to frame the pages.
- With `legacy`, signing in happens on Discourse and returns to www.tira.io, not to beta.tira.io.

## Web server of the frontend (app.tira.io)

The subdomain must serve nothing but this build: any other content on the same origin could run
scripts with the frontend's access to the API.

Example for nginx:

```nginx
server {
	listen 443 ssl;
	http2 on;
	server_name app.tira.io;
	root /srv/tira-frontend/build;

	# Pages without parameters are files (`/tasks` -> tasks.html); everything else is the SPA, which
	# shows its own 404 page for unknown paths.
	location / {
		try_files $uri $uri.html $uri/index.html /404.html;
		add_header Cache-Control "no-cache" always;
		include /etc/nginx/snippets/tira-frontend-headers.conf;
	}

	# Hashed file names: they never change, so browsers may keep them.
	location /_app/immutable/ {
		add_header Cache-Control "public, max-age=31536000, immutable" always;
		include /etc/nginx/snippets/tira-frontend-headers.conf;
	}
}
```

`/etc/nginx/snippets/tira-frontend-headers.conf` adds what a meta tag cannot (`add_header` in a
`location` replaces the server-level ones, hence the snippet):

```nginx
# The CSP of the meta tag still applies; this one only adds what meta tags cannot set.
add_header Content-Security-Policy "frame-ancestors 'none'" always;
add_header Cross-Origin-Resource-Policy "same-origin" always;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
```

## Backend (www.tira.io)

Settings, no code, for both API versions:

- **CORS** (`django-cors-headers`, or Discourse/Disraptor if they answer first):
  - `CORS_ALLOWED_ORIGINS = ["https://app.tira.io"]`: exact. Never a regex for `*.tira.io`, never
    the reflected `Origin`, never `*` (browsers refuse `*` with credentials anyway).
  - `CORS_ALLOW_CREDENTIALS = True`
  - `CORS_ALLOW_HEADERS`: the defaults plus `x-csrftoken`
  - `CORS_EXPOSE_HEADERS = ["x-request-id"]`, so error pages can show the request ID
  - Preflight `OPTIONS` requests must reach the CORS middleware without a session. Check this
    through Discourse/Disraptor first: the legacy API is proxied by them.
- **CSRF:** `CSRF_TRUSTED_ORIGINS = ["https://app.tira.io"]`. Over HTTPS, Django refuses an unsafe
  request whose `Origin` is neither its own host nor in this list. Do **not** set
  `CSRF_COOKIE_DOMAIN`: the frontend does not need to read the cookie.
- **Cookies** stay host-only, `Secure`, `SameSite=Lax` (session `HttpOnly`).
- **Discourse** (legacy sign-out calls it directly): add `https://app.tira.io` to its CORS origins
  (`DISCOURSE_ENABLE_CORS`, `cors_origins`).

`SameSite=Lax` does not protect against other subdomains of tira.io, because they are the same site.
That is why the CSRF token and the exact origin lists above stay necessary.

### Known gaps of the legacy API (unchanged by the static deployment)

From `new_merged_tira_specification.yml`: three endpoints are `@csrf_exempt`, a DRF view does not
enforce CSRF, and some state changes are `GET` requests. Any site can trigger those with the
user's cookies today; only the backend can fix them (v1 replaces them with checked `POST`s).

### Sign-in

- **legacy:** signing in happens on Discourse, `https://www.tira.io/login` (the API's host: the
  session cookie is host-only). Discourse only returns to paths of its own host, so each frontend
  needs a **permalink**, created once by an admin of Discourse (Admin → Permalinks):

  | Frontend               | Permalink URL            | External URL                          |
  | ---------------------- | ------------------------ | ------------------------------------- |
  | `https://beta.tira.io` | `return-to-beta-tira-io` | `https://beta.tira.io/login?returned` |
  | `https://app.tira.io`  | `return-to-app-tira-io`  | `https://app.tira.io/login?returned`  |

  The frontend asks Discourse whether its permalink exists (`/permalink-check.json`) and then signs
  in with `/login?redirect=/return-to-…`. Without the permalink, signing in works, but the user ends
  on the start page of www.tira.io.

- **v1:** `GET /v1/auth/login?next=https://app.tira.io/…` returns to the frontend; the backend must
  check `next` against an allowlist (see `docs/v1-submission-api-proposal.md`).

### Sign-out across the applications (legacy)

Every application that uses the session of `www.tira.io` shares it: the old frontend, the forum on
that host and this frontend. Signing out in one ends it for all of them, and this frontend notices
when the user comes back to its tab (`session.recheck()`).

`forum.tira.io` is the same Discourse on another host, so it has a session of its own, which a
sign-out on `www.tira.io` does not end, and the other way round. Either:

- use one host only: redirect `forum.tira.io` to `www.tira.io` on the server (then signing in is
  shared as well), or
- turn on Discourse's setting `log_out_strict`: signing out then ends all sessions of the user, on
  every host, but also on their other devices.

## Local development against the real API

`TIRA_DEV_PROXY=https://www.tira.io npm run dev` forwards the API through the dev server, so the
API is same-origin and needs no CORS.

Signing in does not work there: the session cookie belongs to www.tira.io, and the browser does not
send it to `localhost`. The sign-in page says so instead of leaving. To be signed in, you can copy
your `_t` cookie of www.tira.io into the cookies of `localhost` by hand in the browser's DevTools;
the proxy then forwards it (not yet tried against www.tira.io). Never put a session cookie into
`.env`, code or a commit: it is a full login to your account, admin rights included.

## Checklist after a deployment

In Chrome, Firefox and Safari: sign in, open a task, submit a run, sign out. In the network panel,
writes carry `X-CSRFToken`, preflights answer 2xx with `Access-Control-Allow-Origin:
https://app.tira.io`, and the console shows no CSP violations.

Framing: `https://app.tira.io/tasks` in an `<iframe>` on another host is refused.
