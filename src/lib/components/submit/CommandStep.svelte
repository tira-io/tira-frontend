<!--
	@component
	One numbered instruction of the wizard: a title, an explanation, optionally a terminal block with
	a copy button and a link. Lines of `code` starting with `#` are comments, indented lines continue
	the previous command, all others start with a prompt.
-->
<script lang="ts">
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import Icon from '../icons/Icon.svelte';
	import { download, openInNew } from '../icons/icons.ts';

	let {
		number,
		title,
		description,
		code,
		copyText,
		link
	}: {
		number: number;
		title: string;
		description?: string;
		code?: string[];
		/** What the copy button copies when it differs from what is shown, e.g. a masked token. */
		copyText?: string;
		link?: { label: string; href: string; download?: boolean };
	} = $props();

	const lines = $derived(
		(code ?? []).map((text) => ({
			text,
			kind: text.startsWith('#') ? 'comment' : text.startsWith(' ') ? 'continued' : 'command'
		}))
	);
	/** The commands without comments, on one line. */
	const commandText = $derived(
		copyText ??
			(code ?? [])
				.filter((line) => !line.startsWith('#'))
				.join(' ')
				.replace(/\s+/g, ' ')
				.trim()
	);
</script>

<section class="step">
	<span class="number" aria-hidden="true">{number}</span>
	<div class="content">
		<div class="head">
			<h3>{title}</h3>
			{#if link}
				<a
					class="link"
					href={link.href}
					target="_blank"
					rel="external noopener noreferrer"
					download={link.download ? '' : undefined}
				>
					{link.label}
					<Icon path={link.download ? download : openInNew} size={16} />
				</a>
			{/if}
		</div>
		{#if description}<p class="description">{description}</p>{/if}
		{#if code}
			<div class="terminal">
				<div class="lines">
					{#each lines as line, index (index)}
						<div class="line {line.kind}">{line.text}</div>
					{/each}
				</div>
				<div class="copy"><LabelledCopyButton value={commandText} label="command" dark /></div>
			</div>
		{/if}
	</div>
</section>

<style>
	.step {
		display: flex;
		gap: 0.75rem;
		padding: 0.625rem 0.875rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	.number {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.875rem;
		font-weight: 700;
	}

	.content {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.875rem;
	}

	h3 {
		margin: 0;
		font-size: 1rem;
		line-height: 1.75rem;
	}

	.link {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.link > :global(svg) {
		align-self: center;
	}

	.description {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.3rem;
	}

	.terminal {
		position: relative;
		display: flex;
		align-items: center;
		/* Tall enough for the copy button, so it never sticks out of the block. */
		min-height: 3rem;
		padding: 0.5rem 6.5rem 0.5rem 0.875rem;
		border-radius: 0.75rem;
		background: #1e2026;
		color: #e8eaf1;
	}

	.lines {
		min-width: 0;
	}

	.line {
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.8rem;
		line-height: 1.25rem;
		/* Long commands wrap instead of scrolling; the copy button holds the exact text. */
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.command::before {
		content: '$ ';
		color: #7f8aa3;
	}

	.continued {
		padding-inline-start: 2ch;
	}

	.comment {
		color: #9aa3b8;
	}

	.copy {
		position: absolute;
		inset: 50% 0.5rem auto auto;
		transform: translateY(-50%);
	}

	@media (width < 720px) {
		.step {
			gap: 0.625rem;
			padding: 0.625rem;
		}

		.terminal {
			min-height: 0;
			padding: 0.5rem 0.625rem 3rem;
		}

		.copy {
			inset: auto 0.5rem 0.5rem auto;
			transform: none;
		}
	}
</style>
