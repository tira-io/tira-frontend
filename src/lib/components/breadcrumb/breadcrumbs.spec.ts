import { describe, expect, it } from 'vitest';
import type { ResolvedPathname } from '$app/types';
import { buildBreadcrumbs } from './breadcrumbs.ts';

const home = '/' as ResolvedPathname;
const labels = (crumbs: { label: string }[]) => crumbs.map((crumb) => crumb.label);

describe('buildBreadcrumbs', () => {
	it('only contains the home page on the home page', () => {
		expect(buildBreadcrumbs({ pathname: '/', home })).toEqual([{ label: 'TIRA', href: '/' }]);
	});

	it('adds a crumb per path segment with the section label', () => {
		const crumbs = buildBreadcrumbs({ pathname: '/datasets', home });

		expect(crumbs).toEqual([
			{ label: 'TIRA', href: '/' },
			{ label: 'Datasets', href: '/datasets' }
		]);
	});

	it('names the claim page', () => {
		expect(labels(buildBreadcrumbs({ pathname: '/claim', home }))).toEqual([
			'TIRA',
			'Claim an upload'
		]);
	});

	it('labels the current page with the title', () => {
		const crumbs = buildBreadcrumbs({
			pathname: '/tasks/author-diarization',
			home,
			title: 'Author Diarization'
		});

		expect(labels(crumbs)).toEqual(['TIRA', 'Tasks', 'Author Diarization']);
		expect(crumbs[2].href).toBe('/tasks/author-diarization');
	});

	it('keeps the base path in every link', () => {
		const crumbs = buildBreadcrumbs({
			pathname: '/TIRA-frontend/tasks/a',
			home: '/TIRA-frontend/' as ResolvedPathname,
			title: 'A'
		});

		expect(crumbs.map((crumb) => crumb.href)).toEqual([
			'/TIRA-frontend/',
			'/TIRA-frontend/tasks',
			'/TIRA-frontend/tasks/a'
		]);
	});

	it('ignores a trailing slash and decodes unknown segments', () => {
		const crumbs = buildBreadcrumbs({ pathname: '/tasks/a%20b/', home });

		expect(labels(crumbs)).toEqual(['TIRA', 'Tasks', 'a b']);
	});

	it('shows the error instead of the path when the page failed', () => {
		const crumbs = buildBreadcrumbs({ pathname: '/tasks/nope', home, error: 'Error 404' });

		expect(labels(crumbs)).toEqual(['TIRA', 'Error 404']);
	});

	it('marks only the current crumb as loading while its title loads', () => {
		const crumbs = buildBreadcrumbs({ pathname: '/tasks/pan-2025', home, titleLoading: true });

		expect(crumbs.map((crumb) => crumb.loading ?? false)).toEqual([false, false, true]);
	});
});
