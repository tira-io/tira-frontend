<script lang="ts">
	import LeaderboardView from '#lib/components/leaderboard/LeaderboardView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<LeaderboardView {data} task={data.task} />
