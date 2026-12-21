import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../errors.ts';
import { redact, withSecret } from './secret.ts';

const SECRET = '3f2b8c1e-0d4a-4f6b-9a7e-5c2d1e0f9b0c';

describe('secrets in error messages', () => {
	it('replaces the secret, also URL-encoded, in message and problem details', () => {
		const error = new DataSourceError('server', `GET /v1/anonymous/${SECRET}: HTTP 500`, {
			status: 500,
			problem: { detail: `Upload ${encodeURIComponent(SECRET)} failed`, instance: `/x/${SECRET}` }
		});

		const redacted = redact(error, SECRET);

		expect(redacted.message).not.toContain(SECRET);
		expect(redacted.message).toMatch(/^GET \/v1\/anonymous\/3f2b.*9b0c: HTTP 500$/);
		expect(JSON.stringify(redacted.problem)).not.toContain('3f2b8c1e-0d4a');
		expect(redacted).toMatchObject({ kind: 'server', status: 500 });
	});

	it('hides a short secret completely', () => {
		expect(redact(new DataSourceError('network', 'GET /a/abc: failed'), 'abc').message).toBe(
			'GET /a/…: failed'
		);
	});

	it('passes the trimmed secret and redacts rejections', async () => {
		await expect(
			withSecret(` ${SECRET} `, async (secret) => {
				throw new DataSourceError('not-found', `GET /x/${secret}`);
			})
		).rejects.toSatisfy((error: DataSourceError) => !error.message.includes(SECRET));
		expect(await withSecret(` ${SECRET} `, async (secret) => secret)).toBe(SECRET);
	});

	it('leaves other errors alone', async () => {
		const other = new TypeError('boom');
		await expect(withSecret(SECRET, () => Promise.reject(other))).rejects.toBe(other);
	});
});
