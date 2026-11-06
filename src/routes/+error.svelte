<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
</script>

<ErrorView status={page.status} error={page.error} path={page.url.pathname} />
