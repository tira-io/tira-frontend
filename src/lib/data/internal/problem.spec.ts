import { describe, expect, it } from 'vitest';
import { readProblem } from './problem.ts';

describe('readProblem', () => {
	it('reads the RFC 9457 members and a request ID extension', () => {
		expect(
			readProblem({
				type: 'about:blank',
				status: 404,
				title: 'Not Found',
				detail: 'There is no task "x".',
				instance: '/v1/tasks/x',
				requestId: 'req-1'
			})
		).toEqual({
			title: 'Not Found',
			detail: 'There is no task "x".',
			instance: '/v1/tasks/x',
			requestId: 'req-1'
		});
	});

	it('reads JSON:API errors, with the details of all of them', () => {
		expect(
			readProblem({
				errors: [
					{ detail: 'This field is required.', status: '400', code: 'required' },
					{ title: 'Invalid', detail: 'Enter a valid URL.', status: '400' },
					'broken'
				]
			})
		).toEqual({ title: 'Invalid', detail: 'This field is required. Enter a valid URL.' });
		expect(readProblem({ errors: [] })).toBeUndefined();
	});

	it('falls back to the X-Request-ID header', () => {
		expect(readProblem({ title: 'Not Found' }, 'req-2')?.requestId).toBe('req-2');
		expect(readProblem({ request_id: 'req-3' }, 'req-2')?.requestId).toBe('req-3');
	});

	it('leaves out empty members and returns nothing for other bodies', () => {
		expect(readProblem({ title: ' ', detail: 'x' })).toEqual({ detail: 'x' });
		expect(readProblem('<html>')).toBeUndefined();
		expect(readProblem(undefined)).toBeUndefined();
	});
});
