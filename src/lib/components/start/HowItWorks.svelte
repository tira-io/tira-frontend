<!--
	@component
	The four steps from the registration to the event: a panel of two or four columns, depending on the
	space it gets, and a timeline on phones. One list for both, so the content is the same everywhere.
	The links of the steps to the pages and the documentation are commented out until those exist.
-->
<script lang="ts">
	// TODO: Bring back the links of the steps (`page`, `docs`) once the pages they lead to exist.
	// import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	// import { DOCS } from '#lib/links.ts';
	import Icon from '../icons/Icon.svelte';
	import { arrowForward, openInNew } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';

	interface Step {
		title: string;
		/** `{link}` becomes `link`. */
		text: string;
		link?: { label: string; href: string };
		/** The page of this site where the step happens. */
		page?: { label: string; href: ResolvedPathname };
		/** Where the documentation explains the step. */
		docs?: { label: string; href: string }[];
	}

	const steps: Step[] = [
		{
			title: 'Register to the Event',
			text: 'Register to the scientific event (e.g., {link}) that hosts the task you are interested in.',
			link: { label: 'CLEF', href: 'https://clef2027.clef-initiative.eu' }
			// page: { label: 'Browse events', href: resolve('/events') },
			// docs: [{ label: 'How to register a team', href: DOCS.register }]
		},
		{
			title: 'Run Baselines',
			text: 'Organizers provide baselines, please run them as inspiration how submissions to the task look like.'
			// page: { label: 'Choose a task', href: resolve('/tasks') },
			// docs: [{ label: 'Run an approach with tira-cli', href: DOCS.runApproach }]
		},
		{
			title: 'Submit your software',
			text: 'Develop your solution in a git repository and submit your solution from there.'
			// docs: [
			// 	{ label: 'Tutorial: your first submission', href: DOCS.tutorial },
			// 	{ label: 'Code submission with tira-cli', href: DOCS.codeSubmission }
			// ]
		},
		{
			title: 'Participate in the Event',
			text: 'You get evaluation results to write a paper and then present your work at the scientific event.'
			// page: { label: 'Papers of past events', href: resolve('/events/publications') }
		}
	];
</script>

<div class="steps">
	<ol>
		{#each steps as step, index (step.title)}
			<li>
				<span class="number" aria-hidden="true">{index + 1}</span>
				<h3>{step.title}</h3>
				<p>
					{#if step.link}
						{@const [before, after] = step.text.split('{link}')}
						{before}<a href={step.link.href} target="_blank" rel="external noopener noreferrer"
							>{step.link.label}</a
						>{after}
					{:else}
						{step.text}
					{/if}
				</p>
				{#if step.page || step.docs}
					<div class="links">
						{#if step.page}
							<Link href={step.page.href}>
								{step.page.label}<Icon path={arrowForward} size={16} />
							</Link>
						{/if}
						{#each step.docs ?? [] as { label, href } (href)}
							<a {href} target="_blank" rel="external noopener noreferrer">
								{label}<Icon path={openInNew} size={16} />
							</a>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ol>
</div>

<style>
	/* The list cannot query its own width, so this wrapper is the container. */
	.steps {
		container-type: inline-size;
	}

	ol {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.5rem 2rem;
		margin: 0;
		padding: 1.5rem 1.75rem 1.75rem;
		border-radius: 1.25rem;
		background: var(--color-surface-low);
		list-style: none;
	}

	@container (width >= 56rem) {
		ol {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	li {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}

	.number {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		margin-bottom: 0.625rem;
		border-radius: 50%;
		background: var(--color-primary);
		color: var(--color-on-dark);
		font-size: 0.9375rem;
		font-weight: 700;
	}

	h3 {
		margin: 0;
		font-size: 1.125rem;
		line-height: 1.625rem;
	}

	p {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.9375rem;
		line-height: 1.375rem;
	}

	.links {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.25rem;
		margin-top: 0.25rem;
	}

	.links :global(a) {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding-block: 0.125rem;
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.375rem;
	}

	/* A timeline: the numbers on a line that connects the steps. */
	@media (width < 760px) {
		ol {
			display: block;
			padding: 0;
			border-radius: 0;
			background: none;
		}

		li {
			position: relative;
			display: block;
			padding: 0 0 1.625rem 3.5rem;
		}

		li:not(:last-child)::before {
			content: '';
			position: absolute;
			top: 2.75rem;
			bottom: 0.25rem;
			left: 1.1875rem;
			width: 2px;
			background: var(--color-primary-container);
		}

		li:last-child {
			padding-bottom: 0.25rem;
		}

		.number {
			position: absolute;
			top: 0;
			left: 0;
			width: 2.5rem;
			height: 2.5rem;
			margin: 0;
			font-size: 1.125rem;
		}

		p {
			margin-top: 0.125rem;
		}
	}
</style>
