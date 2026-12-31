<!-- The end of a heading such as "Code Submissions by <team>": the team links to its registration. -->
<script lang="ts">
	import { getTeamState } from './team-state.svelte.ts';

	let { prefix }: { prefix: string } = $props();

	const team = getTeamState();
</script>

{prefix} by
<a href={team.href('/tasks/[id]/submissions/[team]/registration')}>
	{team.details.value?.name ?? team.team}
</a>
