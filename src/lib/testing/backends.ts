/**
 * The backends of the live system for the end-to-end tests that need a sign-in, answered by the test:
 * the v1 API (`https://api.test`), the current API behind the forum (`https://live.test`) and the
 * archive (`https://archive.test`). `playwright.config.ts` starts the frontend for them.
 *
 * Like the real one, the v1 API allows every origin but no cookies, so the browser refuses its
 * answers if the frontend sends any.
 */
import type { Page, Request, Route } from '@playwright/test';

export const FRONTEND_URL = 'http://localhost:4174';

/** The frontend only opens a local sign-in from `localhost`, see `local-sign-in.ts`. */
const LOGIN_URL = 'http://localhost:4199/auth/discourse/login';

const JSON_API = 'application/vnd.api+json';

type Host = 'api.test' | 'live.test' | 'archive.test';

interface RecordedRequest {
	readonly host: Host;
	/** Method and path, e.g. `GET /api/task-list`. */
	readonly endpoint: string;
	readonly authorization: string | undefined;
}

export interface Backends {
	readonly requests: RecordedRequest[];
	/** The access tokens that work. */
	readonly tokens: Set<string>;
	/** Who is signed in to the forum in this browser. */
	forumUser: string | undefined;
	/** The API keys of `jo`, as the v1 API lists them (their secrets are never kept). */
	readonly apiKeys: { id: string; attributes: Record<string, unknown> }[];
}

/** The endpoints requested from `host`, e.g. `GET /api/task-list`. */
export const requestsTo = ({ requests }: Backends, host: Host): string[] =>
	requests.filter((request) => request.host === host).map(({ endpoint }) => endpoint);

/** Answers for every page of the browser. Nobody is signed in at first; the only user is `jo`. */
export async function mockBackends(page: Page): Promise<Backends> {
	const backends: Backends = { requests: [], tokens: new Set(), forumUser: undefined, apiKeys: [] };
	const codes = new Set<string>();

	const answers: Record<Host, (endpoint: string, request: Request) => Answer | undefined> = {
		'api.test': (endpoint, request) => {
			const token = request.headers().authorization?.replace('Bearer ', '');
			if (token !== undefined && !backends.tokens.has(token)) {
				return { status: 401, body: { errors: [{ detail: 'Invalid token.', status: '401' }] } };
			}
			switch (endpoint) {
				case 'GET /.well-known/tira-configuration':
					return {
						body: {
							loginProviders: [{ name: 'discourse', url: LOGIN_URL }],
							tokenUrl: 'https://api.test/auth/token'
						}
					};
				case 'POST /auth/token':
					if (!codes.delete(request.postDataJSON().code)) {
						return { status: 400, body: { code: 'The code is invalid.' } };
					}
					backends.tokens.add('t1');
					return { body: { access_token: 't1', token_type: 'Bearer', expires_in: 2_592_000 } };
				case 'DELETE /auth/token':
					backends.tokens.delete(token ?? '');
					return { status: 204 };
				case 'GET /v1/user': {
					if (!token) return { status: 401, body: { errors: [] } };
					const attributes = { username: 'jo', name: 'Jo Doe', admin: false };
					return {
						body: {
							data: {
								type: 'users',
								id: 'jo',
								attributes: {
									...attributes,
									avatar: null,
									organizations: [],
									teams: [],
									groups: ['tira_vm_team-a']
								}
							}
						},
						type: JSON_API
					};
				}
			}
			if (!token) return;
			const login = {
				id: 'login',
				attributes: {
					name: 'Login',
					scopes: ['*'],
					groups: null,
					limitedTo: [],
					current: true,
					createdAt: '2026-01-01T10:00:00Z',
					expiresAt: '2026-02-01T10:00:00Z'
				}
			};
			if (endpoint === 'GET /v1/tokens') {
				const data = [login, ...backends.apiKeys].map((key) => ({ type: 'tokens', ...key }));
				return { body: { data }, type: JSON_API };
			}
			if (endpoint === 'POST /v1/tokens') {
				const attributes = request.postDataJSON().data.attributes;
				const id = `key-${backends.apiKeys.length + 1}`;
				const stored = {
					limitedTo: [],
					groups: [],
					current: false,
					createdAt: '2026-01-01T10:00:00Z',
					expiresAt: '2026-04-01T10:00:00Z',
					...attributes
				};
				backends.apiKeys.push({ id, attributes: stored });
				return {
					status: 201,
					body: { data: { type: 'tokens', id, attributes: { ...stored, key: 'tira_secret' } } },
					type: JSON_API
				};
			}
			const revoked = /^DELETE \/v1\/tokens\/(.+)$/.exec(endpoint)?.[1];
			if (revoked !== undefined) {
				const index = backends.apiKeys.findIndex(({ id }) => id === revoked);
				if (index >= 0) backends.apiKeys.splice(index, 1);
				return { status: 204 };
			}
		},
		'live.test': (endpoint) => {
			const { forumUser } = backends;
			switch (endpoint) {
				case 'GET /api/role':
					return {
						body: forumUser
							? { status: 0, role: 'user', csrf: 'c', context: { user_id: forumUser } }
							: { status: 0, role: 'guest', context: {} }
					};
				case 'GET /session/csrf':
					return { body: { csrf: 'discourse' } };
				case `DELETE /session/${forumUser}`:
					backends.forumUser = undefined;
					return { body: { success: 'OK' } };
			}
			return publicData(endpoint, 'Live Task');
		},
		'archive.test': (endpoint) => publicData(endpoint, 'Archive Task')
	};

	const context = page.context();
	for (const host of Object.keys(answers) as Host[]) {
		await context.route(`https://${host}/**`, async (route) => {
			const request = route.request();
			if (request.method() === 'OPTIONS') return fulfill(route, host, { status: 204 });
			const endpoint = `${request.method()} ${new URL(request.url()).pathname}`;
			const { authorization } = request.headers();
			backends.requests.push({ host, endpoint, authorization });
			return fulfill(route, host, answers[host](endpoint, request) ?? { status: 404, body: {} });
		});
	}

	// The login passes through the forum and returns with a code.
	await context.route(`${LOGIN_URL}**`, (route) => {
		backends.forumUser = 'jo';
		codes.add('c1');
		const back = new URL('/login?code=c1', FRONTEND_URL);
		back.searchParams.set('state', new URL(route.request().url()).searchParams.get('state') ?? '');
		return route.fulfill({
			contentType: 'text/html',
			body: `<script>location.replace(${JSON.stringify(back.href)})</script>`
		});
	});
	return backends;
}

/**
 * Signs in without the sign-in page, for the next page that loads: the page that is open does not
 * see it, so it cannot check the new token and end it while the test goes on to the next page.
 * By default with a token that works and in the forum, too.
 */
export async function signInOnNextLoad(
	page: Page,
	backends: Backends,
	token = 't1'
): Promise<void> {
	if (token === 't1') backends.tokens.add(token);
	backends.forumUser = 'jo';
	await page.addInitScript((value) => {
		// Once: a later load must not bring back a token that the page has ended.
		if (sessionStorage.getItem('test-signed-in')) return;
		sessionStorage.setItem('test-signed-in', '1');
		localStorage.setItem(
			'tira-access-token',
			JSON.stringify({ value, expiresAt: Date.now() + 3_600_000 })
		);
	}, token);
}

/** Signs in without the sign-in page, in the page that is open. Otherwise like `signInOnNextLoad`. */
export async function signIn(page: Page, backends: Backends, token = 't1'): Promise<void> {
	if (token === 't1') backends.tokens.add(token);
	backends.forumUser = 'jo';
	await page.evaluate(
		(value) =>
			localStorage.setItem(
				'tira-access-token',
				JSON.stringify({ value, expiresAt: Date.now() + 3_600_000 })
			),
		token
	);
}

interface Answer {
	readonly status?: number;
	readonly body?: unknown;
	readonly type?: string;
}

function fulfill(route: Route, host: Host, { status = 200, body, type }: Answer) {
	return route.fulfill({
		status,
		headers: {
			...(host === 'live.test'
				? {
						'access-control-allow-origin': FRONTEND_URL,
						'access-control-allow-credentials': 'true'
					}
				: { 'access-control-allow-origin': '*' }),
			'access-control-allow-headers': 'accept, authorization, content-type, x-csrf-token',
			'access-control-allow-methods': 'GET, POST, DELETE',
			'content-type': type ?? 'application/json'
		},
		body: body === undefined ? '' : JSON.stringify(body)
	});
}

/** What the live system and the archive both answer; the only task tells them apart. */
function publicData(endpoint: string, taskName: string): Answer | undefined {
	switch (endpoint) {
		case 'GET /api/task-list':
			return { body: { status: 0, context: { role: 'guest', task_list: [task(taskName)] } } };
		case 'GET /info':
			return { body: { version: '1', publicSystemCount: 1, datasetCount: 1, taskCount: 1 } };
	}
}

const task = (name: string) => ({
	task_id: name.toLowerCase().replace(' ', '-'),
	task_name: name,
	task_description: 'About it',
	organizer: 'Webis',
	organizer_id: 'webis',
	web: 'https://webis.de',
	year: 2025,
	featured: false,
	is_ir_task: true,
	dataset_count: 1,
	software_count: 1,
	require_registration: false
});
