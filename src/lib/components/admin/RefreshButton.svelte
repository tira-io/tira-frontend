<!-- @component The action of an Admin section that loads its data again. -->
<script lang="ts">
	import Button from '../button/Button.svelte';
	import { refresh } from '../icons/icons.ts';

	let { loading, onrefresh }: { loading: boolean; onrefresh: () => void } = $props();
</script>

<Button label="Refresh" icon={refresh} variant="outlined" disabled={loading} onclick={onrefresh} />
