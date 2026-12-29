# Deploying the frontend as a static site

Every build is a folder of static files (`build/`, from `@sveltejs/adapter-static`). There is no
Node server, so nothing in this repository can check a request: **the TIRA backend checks every
request itself**. This page lists what the web server of the frontend and the
backend must do for a production build (`legacy` or `v1`).

## Target setup

```
https://www.tira.io    static files of this build      (any static web server or CDN)
https://api.tira.io    REST API v1 and sign-in         TIRA_API_URL=https://api.tira.io
https://forum.tira.io  current API behind Discourse    TIRA_LEGACY_API_URL=https://forum.tira.io
```

The frontend and the forum belong to the same _site_ (`tira.io`), so the browser sends the session
cookie of forum.tira.io with the frontend's requests, and third-party cookie blocking does not apply.
The current API needs that cookie, so signed-in users can only submit or administrate from a subdomain
of tira.io, not from another site (e.g. `*.github.io`).

| Topic           | v1 API (`api.tira.io`)                                                                                                                  | Current API (`forum.tira.io`)                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Who is the user | Access token in the header `Authorization`, never cookies (`credentials: "omit"`)                                                       | HttpOnly cookie `_t` of Discourse, sent only while there is an access token. The frontend never reads, stores or forwards it.    |
| CSRF            | Not possible: browsers never add the token by themselves                                                                                | Django checks `X-CSRFToken` and the `Origin` header. The frontend gets the token from the body of `GET /api/role`, not a cookie. |
| Request origins | The Content Security Policy (meta tag in every page, `src/csp.ts`) only allows requests to the frontend's own origin and these servers. | The same                                                                                                                         |

## Build

```sh
TIRA_DATA_SOURCE=legacy TIRA_API_URL=https://api.tira.io TIRA_LEGACY_API_URL=https://forum.tira.io npm run build
```

- Both URLs are required for `legacy` and `v1`, and must be `https` (plain `http` only for localhost);
  the build fails otherwise.
- All `TIRA_*` values end up in public JavaScript. Never put a secret into them.
- One build per environment: the URLs are part of the build and of its CSP.
- Optional `TIRA_ARCHIVE_URL` (same rules as `TIRA_API_URL`): visitors who are not signed in read from
  this public archive instead, without cookies. The archive must answer the current API and allow the frontend's origin with CORS (no credentials needed). Its origin is added to
  the CSP.

With the repository variable `TIRA_PRODUCTION_BUILD=true`, the `Deploy` workflow also builds the
production variant from the variables of the GitHub environment `production` (`TIRA_DATA_SOURCE`,
`TIRA_API_URL`, `TIRA_LEGACY_API_URL`) and keeps `build/` as the artifact `frontend-production`. Copying it to the server
is up to the TIRA infrastructure.

## GitHub Pages (www.tira.io)

The `Deploy` workflow publishes every push to `main` on GitHub Pages: the live system, built with
`TIRA_DATA_SOURCE=legacy` and the two servers above, served at the root of
`https://www.tira.io`. The demo data of `mock-data/` is only used locally and by the tests.

Setting up the domain (once):

1. DNS: a `CNAME` record `www.tira.io` → `<owner>.github.io`.
2. Settings → Pages: custom domain `www.tira.io`, then "Enforce HTTPS". Until the domain is set,
   the github.io address serves the site below `/<repository>`, where its links and assets break.
3. On the backend, add `https://www.tira.io` wherever `https://app.tira.io` appears under
   [Backend](#backend-forumtiraio): `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and the Discourse
   CORS origins. Until then every API request fails and the pages show their error view.

Limits of GitHub Pages compared with an own server:

- Pages with parameters (`/tasks/…`, `/datasets/…`) come from the fallback `404.html` with HTTP
  status 404. Browsers show them normally; crawlers and uptime checks see a 404.
- No response headers can be set, so `frame-ancestors`, HSTS and the other headers of the nginx
  snippet below are missing. The Content Security Policy of the meta tag still applies, but a meta
  tag cannot forbid other sites to frame the pages.

## Docker image

The `Docker image` workflow publishes `ghcr.io/tira-io/tira-frontend` on every push to `main`
(`latest` and the commit), and for every tag `v*` (the version). The image is the static build behind
nginx (`docker/default.conf`: only the fallback of the single-page app to `404.html`, no API proxy), listening on
port 80.

The addresses are part of the build (see [Build](#build)), so an image is for one backend. The
build arguments `TIRA_API_URL` and `TIRA_LEGACY_API_URL` default to `https://127.0.0.1:8080`, the
backend of the TIRA development stack, which the browser calls directly (the API allows every
origin). **The published image is for that stack only**: it cannot sign in anywhere else, and its
Content Security Policy forbids any other server. For another environment, build an own image:

```sh
docker build \
	--build-arg TIRA_API_URL=https://api.tira.io \
	--build-arg TIRA_LEGACY_API_URL=https://forum.tira.io \
	-t tira-frontend .
```

The backend of that environment must have `TIRA_FRONTEND_URL` set to the address where the image is
served, as it is the only address a sign-in returns to.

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

## Backend (forum.tira.io)

Settings for the current API, no code. `https://app.tira.io` stands for the address of the frontend.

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

Both API sources sign users in through the v1 API
([specification](https://docs.tira.io/development/specification/restapi/index.html)):

1. The sign-in page asks `GET /.well-known/tira-configuration` for the login providers. With one, it
   goes there at once; with several, the user chooses.
2. The provider is the forum. The user signs in there, which also starts the session of the forum.
3. The backend returns to `<TIRA_FRONTEND_URL>/login?code=…&state=…`. The page only accepts a `state`
   that the same tab has sent, so a link cannot sign somebody in to another person's account.
4. The page exchanges the code, which works once and for a minute, for an access token.

**The backend knows one frontend:** it always returns to its setting `TIRA_FRONTEND_URL` (default
`https://www.tira.io`). Nobody can sign in on any other address, e.g. `app.tira.io` or `localhost`.

**The access token** is valid for 30 days and stored in the `localStorage` of the frontend
(`src/lib/data/internal/access-token.ts`), so one sign-in counts in every tab. The API offers no
HttpOnly cookie, so a script injected into a page could read the token. The Content Security Policy
keeps such scripts out: only the build's own scripts run, and requests only go to the servers above.
Do not loosen it, and serve nothing else on the frontend's host.

**Users sign in again** when the token has expired, in every new browser, and after they sign out of the
forum or change the account there: the frontend checks on every visit that the forum knows the same user
(`GET /api/role`), so nobody sees one account and submits as another. While the session of the forum
is alive, signing in again needs no password. Signing out ends both, the token and the session of the
forum.

### API keys and sessions

Signed-in users manage them on the page `/api-keys` ("Your API keys" in the account menu), which
uses `/v1/tokens` of the v1 API
([specification](https://docs.tira.io/development/specification/restapi/index.html)). It is only for
the sources `legacy` and `v1`; the demo (`file`) keeps a few example keys in memory.

- A key has a name, permissions (the scopes), the teams and organizations it may act for (none
  unless chosen, and never more than its owner has) and one of the expiries 30, 90, 180 or 365 days.
  The page can show only keys with limits (`limitedTo`) that exist already; it does not create them.
- The secret of a new key is shown once, in a dialog. The frontend never stores it and the backend
  cannot show it again.
- The page also lists the sessions, i.e. the logins in browsers, marks the one in use and ends them.
  Ending the one in use signs the user out.
- Requests go to `TIRA_API_URL` with the access token of the session. A key cannot manage keys.
  The backend must allow the header `Authorization` and the methods `POST` and `DELETE` for `/v1/`
  in its CORS settings, which it does by default.

### One host for the forum

`forum.tira.io` and `www.tira.io` were the same Discourse with the same API, but each host has a
session of its own. The sign-in must start the session on the host of `TIRA_LEGACY_API_URL`, so
`forum.tira.io` must be the only host. On the server:

1. **Discourse's own host name:** `DISCOURSE_HOSTNAME: forum.tira.io` (in a standard installation in
   `containers/app.yml`, applied with `./launcher rebuild app`). As long as it is `www.tira.io`,
   Google and GitHub return to www.tira.io, so **signing in with them fails here**. Only the
   password sign-in stays on the host where it began.
2. **Google and GitHub:** allow `https://forum.tira.io/auth/google_oauth2/callback` and
   `https://forum.tira.io/auth/github/callback` in their OAuth settings, before step 1.
3. **Django:** `TIRA_API_BASE_URL`, `TIRA_LOGIN_URL`, `TIRA_LOGOUT_URL`, `TIRA_DISRAPTOR_URL` and
   `TIRA_NOTIFICATIONS_URL` to `https://forum.tira.io` (`/.well-known/tira/client`, which the old
   frontend and the `tira` client use).
4. **www.tira.io** redirects to `forum.tira.io`, after step 1.

The backend writes `https://www.tira.io/…` into the links of teams (`link_to_discourse_team`).
The frontend leads links to former hosts to forum.tira.io itself (`FORMER_TIRA_HOSTS` in
`src/lib/links.ts`).

## Local development against the real API

`TIRA_DEV_PROXY=https://forum.tira.io npm run dev` forwards the API through the dev server, so the
API is same-origin and needs no CORS.

Signing in does not work there: the backend returns to `TIRA_FRONTEND_URL` and not to `localhost`. The
sign-in page says so; its button "Sign in anyway" opens the sign-in nevertheless, to try the redirect,
but it ends on that other website. To be signed in, you can take over your sign-in from
www.tira.io by hand in the browser's DevTools (not yet tried), in this order:

1. Copy your cookie `_t` of forum.tira.io into the cookies of `localhost`; the proxy forwards it.
2. Copy the entry `tira-access-token` from the local storage of www.tira.io into that of `localhost`.
   Without the cookie, the frontend finds nobody in the forum and ends the sign-in, also on
   www.tira.io.

Never put either of them into `.env`, code or a commit: each is a full login to your account, admin
rights included. Against a local backend, set its `TIRA_FRONTEND_URL` to the address of the dev server.

## Checklist after a deployment

In Chrome, Firefox and Safari: sign in, open a task, submit a run, sign out. In the network panel,
requests to api.tira.io carry `Authorization` and no cookie, requests to forum.tira.io the cookie and
no `Authorization`, writes there `X-CSRFToken`. Its preflights answer 2xx with `Access-Control-Allow-Origin:
https://app.tira.io`, and the console shows no CSP violations.

Framing: `https://app.tira.io/tasks` in an `<iframe>` on another host is refused.
