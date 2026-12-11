<!--
	@component
	The small TIRA mark of an embedded chart: where the data comes from, as a link to the full
	comparison on TIRA. It opens in a new tab, so the frame itself never leaves the embed page.
-->
<script lang="ts">
	import tiraLogo from '#lib/assets/logos/tira-logo.svg';

	let {
		href,
		source
	}: {
		href: string;
		source?: string;
	} = $props();
</script>

<a
	class="watermark"
	{href}
	target="_blank"
	rel="external noopener"
	title="Open this comparison on TIRA"
>
	{#if source}<span class="source">{source}</span>{/if}
	<span class="mark">
		<img src={tiraLogo} alt="" width="15" height="15" />
		TIRA
	</span>
	<span class="sr-only">(opens in a new tab)</span>
</a>

<style>
	.watermark {
		display: flex;
		align-items: baseline;
		justify-content: flex-end;
		gap: 0.75rem;
		min-width: 0;
		color: var(--color-text-muted);
		font-size: 0.6875rem;
		text-decoration: none;
		opacity: 0.7;
		transition: opacity 0.15s;
	}

	.watermark:hover,
	.watermark:focus-visible {
		opacity: 1;
	}

	.watermark:focus-visible {
		outline: 2px solid var(--focus-ring);
		outline-offset: 2px;
		border-radius: 0.25rem;
	}

	.source {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mark {
		display: inline-flex;
		flex: none;
		align-items: baseline;
		gap: 0.25rem;
		color: var(--color-text);
		font-size: 0.75rem;
		font-weight: 800;
		letter-spacing: 0.04em;
	}

	.mark img {
		display: block;
		translate: 0 0.15em;
	}
</style>
