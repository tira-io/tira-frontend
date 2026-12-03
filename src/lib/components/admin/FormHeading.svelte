<!--
	@component
	The heading of an admin form's step: what the step decides, one sentence on it, and why the last
	save failed.
-->
<script lang="ts">
	let { title, lead, failure }: { title: string; lead: string; failure?: string } = $props();
</script>

<h3>{title}</h3>
<p class="lead">{lead}</p>
{#if failure}<p class="failure" role="alert">{failure}</p>{/if}

<style>
	h3 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.75rem;
		letter-spacing: -0.3px;
	}

	.lead {
		max-width: 47.5rem;
		margin: 0.125rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.9rem;
		line-height: 1.35rem;
	}

	.failure {
		margin: 0.75rem 0 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	@media (width < 720px) {
		h3 {
			font-size: 1.25rem;
			line-height: 1.625rem;
		}
	}
</style>
