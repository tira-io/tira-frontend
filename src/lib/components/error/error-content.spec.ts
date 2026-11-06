import { describe, expect, it, vi } from 'vitest';
import { error } from '@sveltejs/kit';
import { buildTrace, errorFromReason, errorText, reportUrl } from './error-content.ts';

const states = (status: number, kind?: Parameters<typeof buildTrace>[1]) =>
	buildTrace(status, kind).map((step) => `${step.state}:${step.result}`);

describe('buildTrace', () => {
	it('stops at the step that failed', () => {
		expect(states(404)).toEqual(['ok:OK', 'ok:OK', 'failed:404', 'skipped:Not reached']);
		expect(states(403)).toEqual([
			'ok:OK',
			'failed:403',
			'skipped:Not reached',
			'skipped:Not reached'
		]);
		expect(states(502)).toEqual(['ok:OK', 'ok:OK', 'ok:OK', 'failed:502']);
	});

	it('reports a network error as no response', () => {
		expect(states(503, 'network')[0]).toBe('failed:No response');
	});
});

describe('errorText', () => {
	it('prefers the problem details of the backend', () => {
		expect(errorText(404, 'not-found', { title: 'Task gone', detail: 'It was archived.' })).toEqual(
			{
				title: 'Task gone',
				description: 'It was archived.'
			}
		);
	});

	it('falls back to a text per status', () => {
		expect(errorText(404, undefined).title).toBe('Page not found');
		expect(errorText(404, undefined, { detail: 'Custom.' })).toMatchObject({
			title: 'Page not found',
			description: 'Custom.'
		});
		expect(errorText(503, 'network').title).toBe('TIRA is not reachable');
	});
});

describe('reportUrl', () => {
	it('prefills an issue with path, status and request ID', () => {
		const url = new URL(reportUrl({ path: '/tasks/x', status: 404, requestId: 'req-1' }));
		expect(url.searchParams.get('title')).toBe('Error 404 on /tasks/x');
		expect(url.searchParams.get('body')).toContain('Request ID: req-1');
	});
});

describe('errorFromReason', () => {
	it('keeps status and body of a SvelteKit error', () => {
		const reason = (() => {
			try {
				error(404, 'Task not found');
			} catch (caught) {
				return caught;
			}
		})();
		expect(errorFromReason(reason)).toMatchObject({
			status: 404,
			error: { message: 'Task not found' }
		});
	});

	it('hides the message of an unexpected error and logs it instead', () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(errorFromReason(new TypeError('x is undefined'))).toEqual({
			status: 500,
			error: { status: 500, message: 'Internal Error' }
		});
		expect(log).toHaveBeenCalledOnce();
		log.mockRestore();
	});
});
