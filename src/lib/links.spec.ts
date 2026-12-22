import { expect, it } from 'vitest';
import { organizerContactUrl } from './links.ts';

it('writes to the group of the organizer in the forum', () => {
	const url = new URL(organizerContactUrl('touche', 'Request on Argument & Image'));
	expect(url.origin + url.pathname).toBe('https://forum.tira.io/new-message');
	expect(url.searchParams.get('username')).toBe('tira_org_touche');
	expect(url.searchParams.get('title')).toBe('Request on Argument & Image');
});
