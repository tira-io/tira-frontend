<!--
	@component
	The status of a run as icons with text alternatives: review, submission type and visibility.
-->
<script module lang="ts">
	import type { LeaderboardEntry } from '#lib/data/index.ts';
	import { cancel, checkCircle, help, upload, visibility, visibilityOff } from '../icons/icons.ts';

	type StatusIcon = { icon: string; label: string; tone: 'ok' | 'error' | 'muted' };

	const REVIEW: Record<LeaderboardEntry['review'], StatusIcon> = {
		valid: { icon: checkCircle, label: 'Reviewed: valid', tone: 'ok' },
		invalid: { icon: cancel, label: 'Reviewed: invalid', tone: 'error' },
		unreviewed: { icon: help, label: 'Not reviewed yet', tone: 'muted' }
	};

	/** The status of a run, in the order it is shown. */
	export function runStatus(entry: LeaderboardEntry): StatusIcon[] {
		return [
			REVIEW[entry.review],
			...(entry.submission === 'upload'
				? [{ icon: upload, label: 'Uploaded run', tone: 'muted' } as const]
				: []),
			entry.published
				? { icon: visibility, label: 'Published', tone: 'muted' }
				: { icon: visibilityOff, label: 'Not published', tone: 'muted' }
		];
	}

	/** The status as text, where icons can't be shown (e.g. the cards on phones). */
	export function runStatusText(entry: LeaderboardEntry): string {
		return runStatus(entry)
			.map(({ label }) => label)
			.join(' · ');
	}
</script>

<script lang="ts">
	import Icon from '../icons/Icon.svelte';

	let { entry }: { entry: LeaderboardEntry } = $props();

	const icons = $derived(runStatus(entry));
</script>

<span class="status">
	{#each icons as { icon, label, tone } (label)}
		<span class="icon {tone}" role="img" aria-label={label} title={label}>
			<Icon path={icon} size={15} />
		</span>
	{/each}
</span>

<style>
	/* Centred in the row like the text beside it, not on the text's baseline. */
	.status {
		display: inline-flex;
		gap: 0.125rem;
		vertical-align: middle;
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
