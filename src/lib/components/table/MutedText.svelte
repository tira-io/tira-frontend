<!--
	@component
	Text whose beginning is grey, e.g. the part of a name the row above repeats. Inside a link only
	the colour changes; the whole text stays the link.
-->
<script lang="ts">
	let {
		text,
		muted
	}: {
		text: string;
		/** The beginning of `text` to show in grey. Ignored if `text` does not start with it. */
		muted?: string;
	} = $props();

	const prefix = $derived(muted && text.startsWith(muted) ? muted : '');
</script>

{#if prefix}<span class="muted">{prefix}</span>{text.slice(prefix.length)}{:else}{text}{/if}

<style>
	.muted {
		color: var(--color-text-muted);
	}
</style>
