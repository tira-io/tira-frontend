/**
 * The link the TIRA client prints after an anonymous upload (`tira-cli upload --anonymous`):
 * `<TIRA>/claim-submission/<id>`, the old frontend's claim page. It forwards to `/claim#<id>` at
 * once, so the secret ID leaves the path: it is not kept in the history, and pages opened from
 * here do not get it as referrer. The request for this page itself still had it in its path.
 */
import { resolve } from '$app/paths';
import { normalizeClaimId } from '#lib/components/claim/claim.ts';
import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// The IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = false;
export const ssr = false;

export const load: PageLoad = ({ params }) => {
	const id = normalizeClaimId(params.uuid);
	redirect(307, id ? `${resolve('/claim')}#${encodeURIComponent(id)}` : resolve('/claim'));
};
