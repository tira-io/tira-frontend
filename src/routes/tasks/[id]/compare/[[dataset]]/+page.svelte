<script lang="ts">
	import CompareView from '#lib/components/compare/CompareView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<CompareView {data} />
