<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		arrowForward,
		github,
		gridView,
		groups,
		lock,
		refresh,
		visibilityOff
	} from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import CtaLink from '#lib/components/start/CtaLink.svelte';
	import FeaturedTaskCard from '#lib/components/start/FeaturedTaskCard.svelte';
	import HowItWorks from '#lib/components/start/HowItWorks.svelte';
	import SellingPoints, { type SellingPoint } from '#lib/components/start/SellingPoints.svelte';
	import TiraDiagram from '#lib/components/start/TiraDiagram.svelte';
	import { expectedFeatures, type Task } from '#lib/data/index.ts';
	import { formatCount } from '#lib/format.ts';
	import { DOCS_URL, REPOSITORY_URL } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type PlatformNumbers = {
		taskCount: number;
		systemCount: number;
		datasetCount: number;
		eventCount: number;
	};

	/** The numbers with their pages; without `numbers`, their placeholders. */
	const numberItems = (numbers?: PlatformNumbers) => [
		{ value: numbers?.eventCount, label: 'scientific events', href: resolve('/events') },
		{ value: numbers?.taskCount, label: 'shared tasks', href: resolve('/tasks') },
		{ value: numbers?.systemCount, label: 'evaluated systems', href: resolve('/systems') },
		{ value: numbers?.datasetCount, label: 'datasets', href: resolve('/datasets') }
	];

	/** What sets TIRA apart, right below the hero. */
	const sellingPoints: SellingPoint[] = [
		{
			icon: groups,
			title: 'Collaboration',
			text: 'Before and during a scientific event, organizers and participants collaborate in a shared task.'
		},
		{
			icon: refresh,
			title: 'Reproducibility',
			text: 'A different team runs the software of participants to increase reproducibility.'
		},
		{
			icon: visibilityOff,
			title: 'Blinded Experimentation',
			text: 'A team can formulate their hypothesis before evaluation results get accessible.'
		},
		{
			icon: lock,
			title: 'Private Test Data',
			text: 'The test data remains private until the shared task is over to ensure meaningful evaluations.'
		}
	];
</script>

<svelte:head>
	<title>TIRA · Shared tasks with software submissions</title>
	<meta
		name="description"
		content="TIRA hosts shared tasks in information retrieval and natural language processing. Participants submit software instead of predictions, which runs on hidden test data and is kept for later reproduction."
	/>
</svelte:head>

<!-- Platform numbers, or their placeholders while they load. Left out if they fail. -->
{#snippet numbers(variant: 'plain' | 'cards')}
	{#await data.numbers}
		{@render numberList(variant)}
	{:then numbers}
		{@render numberList(variant, numbers)}
	{:catch}
		<!-- The start page works without its numbers. -->
	{/await}
{/snippet}

{#snippet numberList(variant: 'plain' | 'cards', numbers?: PlatformNumbers)}
	<ul class="numbers {variant}" aria-label="TIRA in numbers" aria-busy={!numbers}>
		{#each numberItems(numbers) as item (item.label)}
			<li>
				<a href={item.href}>
					<b>
						{#if item.value !== undefined}
							{formatCount(item.value)}
						{:else}
							<Skeleton width="4ch" />
						{/if}
					</b>
					{item.label}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<!-- The featured tasks: a grid on wide screens, a row to swipe through on phones. -->
{#snippet featured(headingId: string)}
	{#await data.featured}
		{#if expectedFeatures.featuredTasks}
			{@render featuredSection(headingId)}
		{/if}
	{:then tasks}
		{#if tasks.length > 0}{@render featuredSection(headingId, tasks)}{/if}
	{:catch}
		<!-- Without featured tasks, the section is left out. -->
	{/await}
{/snippet}

{#snippet featuredSection(headingId: string, tasks?: Task[])}
	<section class="container section" aria-labelledby={headingId} aria-busy={!tasks}>
		<div class="section-head">
			<div>
				<h2 id={headingId}>Featured tasks</h2>
				<p class="wide-only">
					These tasks are currently accepting submissions. Each task page has the datasets, the
					evaluation measures and the rules for participants.
				</p>
			</div>
			<CtaLink variant="text" href={resolve('/tasks')} trailingIcon={arrowForward}>
				All tasks
			</CtaLink>
		</div>
		<ul class="featured">
			{#if tasks}
				{#each tasks as task (task.id)}
					<li><FeaturedTaskCard {task} /></li>
				{/each}
			{:else}
				{#each { length: 3 }, index (index)}
					<li><FeaturedTaskCard {index} /></li>
				{/each}
			{/if}
		</ul>
	</section>
{/snippet}

<div class="start">
	<section class="container hero" aria-labelledby="hero-heading">
		<h1 id="hero-heading">TIRA Integrated Research Architecture</h1>
		<div class="intro">
			<p class="lead">
				TIRA is a platform for experiments in artificial intelligence that ensures blinded
				experiments and reproducibility.
			</p>
			<div class="actions wide-only">
				<CtaLink href={resolve('/tasks')} icon={gridView}>Browse tasks</CtaLink>
				<CtaLink variant="outlined" href="#how-a-submission-works">How to submit</CtaLink>
				<CtaLink variant="text" href={REPOSITORY_URL} icon={github}>GitHub</CtaLink>
			</div>
			<div class="phone-only">{@render numbers('cards')}</div>
			<div class="actions phone-only">
				<CtaLink variant="text" href={resolve('/tasks')} trailingIcon={arrowForward}>
					Browse tasks
				</CtaLink>
			</div>
			<div class="wide-only">{@render numbers('plain')}</div>
		</div>
		<div class="preview wide-only">
			<div class="tone" aria-hidden="true"></div>
			<div class="diagram-card"><TiraDiagram /></div>
		</div>
	</section>

	<section class="container section phone-only">
		<p class="about">TIRA helps to organize shared tasks with software submissions.</p>
		<div class="diagram-card"><TiraDiagram /></div>
	</section>

	<section class="container section offers" aria-labelledby="offers-heading">
		<div class="section-head">
			<div>
				<h2 id="offers-heading">Evaluation as a Service for Shared Tasks</h2>
				<p class="wide-only">TIRA supports shared tasks hosted at scientific events.</p>
			</div>
		</div>
		<SellingPoints points={sellingPoints} />
	</section>

	<div class="wide-only">{@render featured('featured-heading')}</div>

	<section class="container section" aria-labelledby="how-a-submission-works">
		<div class="section-head">
			<div>
				<h2 id="how-a-submission-works">How a submission works</h2>
				<p class="wide-only">
					The test data is in TIRA that also collects the software of participants to allow that the
					organizers of the shared task run the software on the private test data.
				</p>
			</div>
		</div>
		<HowItWorks />
		<div class="actions wide-only">
			<CtaLink variant="outlined" href={DOCS_URL}>Read the documentation</CtaLink>
		</div>
	</section>

	<div class="phone-only">{@render featured('featured-heading-phone')}</div>

	<div class="container">
		<section class="band" aria-labelledby="band-heading">
			<div>
				<h2 id="band-heading">Looking for a task?</h2>
				<p>
					Sign up, register a team for a task and submit your software. If you get stuck, the
					documentation and the forum can help.
				</p>
			</div>
			<div class="actions">
				<CtaLink variant="light" href={resolve('/tasks')}>Browse tasks</CtaLink>
			</div>
		</section>
	</div>
</div>

<style>
	/* Sections of only one of the two designs. */
	@media (width >= 760px) {
		.phone-only {
			display: none !important;
		}
	}

	@media (width < 760px) {
		.wide-only {
			display: none !important;
		}
	}

	.start {
		padding-bottom: 3rem;
	}

	h2 {
		margin: 0;
		scroll-margin-top: 1.5rem;
		color: var(--color-primary-dark);
		font-size: 2rem;
		line-height: 2.5rem;
		letter-spacing: -0.025rem;
	}

	/* Hero. */
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 2rem 4rem;
		padding-block: 4rem 4.5rem;
	}

	.intro {
		flex: 1 1 30rem;
		min-width: 0;
	}

	h1 {
		flex: 1 1 100%;
		margin: 0;
		color: var(--color-primary-dark);
		font-size: 3.5rem;
		line-height: 4rem;
		letter-spacing: -0.0875rem;
		text-wrap: balance;
	}

	.lead {
		max-width: 34rem;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 1.1875rem;
		line-height: 1.875rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-top: 2rem;
	}

	.preview {
		position: relative;
		flex: 1 1 28rem;
		min-width: 0;
		max-width: 37.5rem;
	}

	/* A tinted shape behind the card. */
	.tone {
		position: absolute;
		inset: 1.75rem -1.25rem -1.75rem 1.75rem;
		border-radius: 2rem;
		background: var(--color-primary-container);
	}

	.diagram-card {
		position: relative;
		padding: 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.5rem;
		background: var(--color-surface-low);
		box-shadow: 0 8px 24px rgb(16 38 74 / 0.12);
	}

	/* Numbers. */
	.numbers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2.5rem;
		margin: 2.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.numbers li {
		display: flex;
		flex-direction: column;
	}

	.numbers b {
		color: var(--color-primary-dark);
		font-size: 2rem;
		line-height: 2.25rem;
		letter-spacing: -0.03rem;
		font-variant-numeric: tabular-nums;
	}

	.numbers a {
		display: flex;
		flex-direction: column;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.numbers.cards {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
		margin-top: 1.625rem;
	}

	.numbers.cards li {
		padding: 0.75rem;
		border-radius: 0.83rem;
		background: var(--color-primary-container);
	}

	.numbers.cards b,
	.numbers.cards a {
		color: var(--color-on-primary-container);
	}

	.numbers.cards b {
		font-size: 1.5rem;
		line-height: 1.875rem;
	}

	.numbers.cards a {
		font-size: 0.8125rem;
		line-height: 1.125rem;
	}

	/* Sections. */
	.section {
		padding-block: 1.5rem 3.5rem;
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
		margin-bottom: 1.5rem;
	}

	.section-head p {
		max-width: 39rem;
		margin: 0.25rem 0 0;
		color: var(--color-text-muted);
		font-size: 1.0625rem;
		line-height: 1.625rem;
	}

	.featured {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(18.75rem, 1fr));
		gap: 1.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.featured li {
		display: grid;
	}

	/* Call to action at the end. */
	.band {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem 3rem;
		margin-top: 0.5rem;
		padding: 3rem;
		border-radius: 1.75rem;
		background: var(--color-primary-dark);
		color: var(--color-on-dark-muted);
		--focus-ring: var(--color-accent-on-dark);
	}

	.band h2 {
		color: var(--color-on-dark);
		font-size: 2.25rem;
		line-height: 2.625rem;
	}

	.band p {
		max-width: 35rem;
		margin: 0.5rem 0 0;
		font-size: 1.0625rem;
		line-height: 1.625rem;
	}

	.band .actions {
		margin: 0;
	}

	@media (width < 1000px) {
		h1 {
			font-size: 3rem;
			line-height: 3.25rem;
		}
	}

	/* Phones. */
	@media (width < 760px) {
		.hero {
			display: block;
			padding-block: 1.75rem 1.875rem;
		}

		h1 {
			font-size: 2.5rem;
			line-height: 2.75rem;
			letter-spacing: -0.0625rem;
		}

		.lead {
			margin-top: 0.875rem;
			font-size: 1rem;
			line-height: 1.5625rem;
		}

		.actions {
			margin-top: 1.625rem;
		}

		.actions.phone-only {
			justify-content: center;
			margin-top: 1rem;
		}

		h2 {
			font-size: 1.5rem;
			line-height: 1.875rem;
			margin-bottom: 0.875rem;
		}

		.section {
			padding-block: 2.25rem 0;
		}

		/* Followed by the submission flow card, which has no space of its own above it. */
		.offers {
			padding-bottom: 1.875rem;
		}

		.section-head {
			flex-wrap: nowrap;
			align-items: center;
			margin-bottom: 0.875rem;
		}

		.section-head h2 {
			margin: 0;
		}

		.about {
			margin: 0;
			color: var(--color-text-muted);
			font-size: 1.0625rem;
			line-height: 1.6875rem;
		}

		/* No box around the diagram on phones, so it gets the full width of the screen. */
		.about + .diagram-card {
			margin: 1rem calc(-1 * var(--container-padding));
			padding: 0;
			border: 0;
			border-radius: 0;
			background: none;
			box-shadow: none;
		}

		/* A row of cards to swipe through, each snapping to the start. */
		.featured {
			display: flex;
			gap: 0.75rem;
			margin-inline: calc(-1 * var(--container-padding));
			padding: 0 var(--container-padding) 0.5rem;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			scroll-padding-inline: var(--container-padding);
			scrollbar-width: none;
		}

		.featured li {
			flex: 0 0 18rem;
			scroll-snap-align: start;
		}

		.band {
			display: block;
			margin-top: 2.75rem;
			padding: 2rem 1.25rem 1.75rem;
			border-radius: 1.5rem;
		}

		.band h2 {
			margin: 0;
			font-size: 1.75rem;
			line-height: 2.125rem;
		}

		.band p {
			margin: 0.625rem 0 1.375rem;
			font-size: 1rem;
			line-height: 1.5625rem;
		}

		.band .actions :global(.cta) {
			height: 3.75rem;
			font-size: 1.0625rem;
		}
	}
</style>
