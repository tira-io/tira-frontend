<!--
	Claiming a run that was uploaded with the TIRA client without signing in. The secret ID of the
	upload stays in the URL's hash (`/claim#<id>`): browsers never send it to a server, so it is in
	no access log, referrer or analytics. It is also kept out of the page title.
-->
<script lang="ts">
	import { page } from '$app/state';
	import {
		claimIdFromHash,
		rememberClaimId,
		takeRememberedClaimId,
		type ClaimDeps
	} from '#lib/components/claim/claim.ts';
	import ClaimView from '#lib/components/claim/ClaimView.svelte';
	import {
		getAnonymousSubmissionService,
		getDataSource,
		getSoftwareService,
		getSubmissionService
	} from '#lib/data/index.ts';
	import { returnPathOf, session } from '#lib/session/session.svelte.ts';
	import { onMount } from 'svelte';

	/** Read from the hash in the browser; prerendered pages have none. */
	let id: string | undefined = $state();

	onMount(() => {
		// Back from signing in: the ID waited in the tab's session storage, not in the return path.
		const remembered = claimIdFromHash(location.hash) ? undefined : takeRememberedClaimId();
		if (remembered) {
			history.replaceState(history.state, '', `#${encodeURIComponent(remembered)}`);
		}
		const read = () => (id = claimIdFromHash(location.hash));
		read();
		addEventListener('hashchange', read);
		return () => removeEventListener('hashchange', read);
	});

	/** A new ID goes into the hash, which `hashchange` then reads, like a link to it. */
	function lookup(next: string) {
		location.hash = encodeURIComponent(next);
	}

	const deps: ClaimDeps = {
		anonymous: () => getAnonymousSubmissionService(),
		getDataset: async (datasetId) => (await getDataSource()).getDataset(datasetId),
		getSubmitAccess: async (taskId) => (await getSubmissionService()).getSubmitAccess(taskId),
		listUploadGroups: async (submitter, taskId) =>
			(await getSoftwareService()).listUploadGroups(submitter, taskId)
	};

	// The hash is not part of the return path: the ID never travels to the sign-in page. A guest's ID
	// is kept for this tab instead, so it is back when they return from signing in.
	const loginHref = $derived(session.loginHref(returnPathOf(page.url)));
	$effect(() => {
		if (id && session.viewer?.kind === 'guest') rememberClaimId(id);
	});
</script>

<svelte:head>
	<title>Claim an upload · TIRA</title>
</svelte:head>

<div class="container">
	<h1>Claim an upload</h1>
	<p class="lead">
		Runs uploaded with the TIRA client without signing in (<code>tira-cli upload --anonymous</code>)
		get a secret ownership ID. Enter it to see the run and to claim it for your team, so you can
		submit it to the task.
	</p>
	<ClaimView {id} onlookup={lookup} {deps} viewer={session.viewer} {loginHref} />
</div>

<style>
	h1 {
		margin: 1.5rem 0 0.5rem;
	}

	.lead {
		max-width: 48rem;
		margin: 0 0 1.5rem;
		color: var(--color-text-muted);
		line-height: 1.5rem;
	}
</style>
