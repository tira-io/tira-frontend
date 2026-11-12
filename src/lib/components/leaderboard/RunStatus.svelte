<!--
	@component
	The status of a run as icons with text alternatives: review, submission type and visibility.
-->
<script lang="ts">
	import type { LeaderboardEntry } from '#lib/data/index.ts';
	import Icon from '../icons/Icon.svelte';
	import { cancel, checkCircle, help, upload, visibility, visibilityOff } from '../icons/icons';

	let { entry }: { entry: LeaderboardEntry } = $props();

	type StatusIcon = { icon: string; label: string; tone: 'ok' | 'error' | 'muted' };

	const REVIEW: Record<LeaderboardEntry['review'], StatusIcon> = {
		valid: { icon: checkCircle, label: 'Reviewed: valid', tone: 'ok' },
		invalid: { icon: cancel, label: 'Reviewed: invalid', tone: 'error' },
		unreviewed: { icon: help, label: 'Not reviewed yet', tone: 'muted' }
	};

	const icons = $derived<StatusIcon[]>([
		REVIEW[entry.review],
		...(entry.submission === 'upload'
			? [{ icon: upload, label: 'Uploaded run', tone: 'muted' } as const]
			: []),
		entry.published
			? { icon: visibility, label: 'Published', tone: 'muted' }
			: { icon: visibilityOff, label: 'Not published', tone: 'muted' }
	]);
</script>

<span class="status">
	{#each icons as { icon, label, tone } (label)}
		<span class="icon {tone}" role="img" aria-label={label} title={label}>
			<Icon path={icon} size={15} />
		</span>
	{/each}
</span>

<style>
	.status {
		display: inline-flex;
		gap: 0.125rem;
		margin-left: 0.375rem;
		vertical-align: -0.125rem;
	}

	.icon {
		display: inline-flex;
	}

	.ok {
		color: #1e7d32;
	}

	.error {
		color: var(--color-error);
	}

	.muted {
		color: var(--color-text-muted);
	}
</style>
