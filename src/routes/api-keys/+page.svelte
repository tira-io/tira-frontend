<!--
	The API keys of the signed-in user. Like every page, it is an empty shell that loads in the
	browser: nothing about a user is ever prerendered.
-->
<script lang="ts">
	import { page } from '$app/state';
	import ApiKeysView from '#lib/components/account/ApiKeysView.svelte';
	import { getApiKeyService } from '#lib/data/index.ts';
	import { returnPathOf, session } from '#lib/session/session.svelte.ts';

	const loginHref = () => session.loginHref(returnPathOf(page.url));
</script>

<svelte:head>
	<title>API keys · TIRA</title>
</svelte:head>

<ApiKeysView
	viewer={session.viewer}
	{loginHref}
	service={() => getApiKeyService()}
	onlogout={() => session.logout()}
/>
