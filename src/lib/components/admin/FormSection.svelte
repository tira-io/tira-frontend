<!--
	@component
	A group of related fields in an admin form, with a title and an optional sentence on what they
	decide. A fieldset, so assistive technology reads the title with each field.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		children
	}: {
		title: string;
		description?: string;
		children: Snippet;
	} = $props();
</script>

<fieldset>
	<legend>{title}</legend>
	{#if description}<p class="description">{description}</p>{/if}
	<div class="fields">{@render children()}</div>
</fieldset>

<style>
	fieldset {
		margin: 0;
		padding: 1rem 1.125rem 1.125rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
		min-width: 0;
	}

	legend {
		float: left;
		width: 100%;
		margin: 0 0 0.125rem;
		padding: 0;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.5rem;
	}

	.description {
		clear: both;
		margin: 0 0 0.25rem;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	.fields {
		clear: both;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding-top: 0.625rem;
	}
</style>
