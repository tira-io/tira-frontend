<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/icons/Icon.svelte';
	import {
		arrowForward,
		assignment,
		compare,
		github,
		gridView,
		groups,
		leaderboard,
		lock,
		refresh,
		visibility
	} from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import CtaLink from '#lib/components/start/CtaLink.svelte';
	import FeaturedTaskCard from '#lib/components/start/FeaturedTaskCard.svelte';
	import HowItWorks from '#lib/components/start/HowItWorks.svelte';
	import SellingPoints, { type SellingPoint } from '#lib/components/start/SellingPoints.svelte';
	import SubmissionFlow from '#lib/components/start/SubmissionFlow.svelte';
	import TiraDiagram from '#lib/components/start/TiraDiagram.svelte';
	import { expectedFeatures, type Task } from '#lib/data/index.ts';
	import { formatCount } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const DOCS = 'https://docs.tira.io/';
	const GITHUB = 'https://github.com/tira-io/tira';

	type PlatformNumbers = { taskCount: number; systemCount: number; datasetCount: number };

	/** The numbers with their pages; without `numbers`, their placeholders. */
	const numberItems = (numbers?: PlatformNumbers) => [
		{ value: numbers?.taskCount, label: 'tasks', href: resolve('/tasks') },
		{ value: numbers?.systemCount, label: 'published systems', href: resolve('/systems') },
		{ value: numbers?.datasetCount, label: 'datasets', href: resolve('/datasets') }
	];

	/** What sets TIRA apart, right below the hero. */
	const sellingPoints: SellingPoint[] = [
		{
			icon: refresh,
			title: 'Reproducibility',
			text: 'Every submission is kept as runnable software, so its results can be reproduced and checked years later.'
		},
		{
			icon: leaderboard,
			title: 'Shared tasks',
			text: 'Organizers host shared tasks such as PAN and Touché. Teams submit to them and compare on a common leaderboard.'
		},
		{
			icon: lock,
			title: 'Evaluation as a service',
			text: 'TIRA runs your software on private test data and reports the scores. The test data never leaves the platform.'
		},
		{
			icon: visibility,
			title: 'Agentic evaluation and AI oversight',
			text: 'AI agents run in isolated, controlled environments, so their behavior can be evaluated and overseen, not only their output.'
		}
	];

	const reasons = [
		{
			icon: lock,
			title: 'Blinded evaluation',
			text: 'Participants only get their scores back. Since nobody sees the test data, nobody can tune their system to it.'
		},
		{
			icon: refresh,
			title: 'Reproducible research',
			text: 'Each submission is stored. We can run it again years later and check whether the numbers still hold.'
		},
		{
			icon: compare,
			title: 'Fair comparison',
			text: 'All systems are evaluated on the same data with the same measures, so the leaderboard compares like with like.'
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
				<b
					>{#if item.value !== undefined}{formatCount(item.value)}{:else}<Skeleton
							width="4ch"
						/>{/if}</b
				>
				<a href={item.href}>{item.label}</a>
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
		<div class="intro">
			<h1 id="hero-heading">Evaluation as a service.</h1>
			<p class="lead">
				TIRA is a platform for shared tasks in information retrieval and natural language
				processing. You submit your software, TIRA runs it on private test data you never see, and
				every result can be repeated.
			</p>
			<div class="actions wide-only">
				<CtaLink href={resolve('/tasks')} icon={gridView}>Browse tasks</CtaLink>
				<CtaLink variant="outlined" href="#how">How it works</CtaLink>
				<CtaLink variant="text" href={GITHUB} icon={github}>GitHub</CtaLink>
			</div>
			<div class="actions phone-only">
				<CtaLink href={resolve('/tasks')} size="large" trailingIcon={arrowForward}>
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

	<section class="container section offers" aria-labelledby="offers-heading">
		<div class="section-head">
			<div>
				<h2 id="offers-heading">What TIRA offers</h2>
				<p class="wide-only">From hosting a shared task to overseeing AI agents.</p>
			</div>
		</div>
		<SellingPoints points={sellingPoints} />
	</section>

	<div class="container phone-only"><SubmissionFlow /></div>

	<section class="container section phone-only" aria-labelledby="about-heading">
		<h2 id="about-heading" class="large">What is TIRA?</h2>
		<p class="about">
			TIRA is developed and run by the Webis group. Organizers use it to host shared tasks such as
			PAN or Touché, teams use it to submit their systems, and the results are published on a
			leaderboard for each task.
		</p>
		{@render numbers('cards')}
	</section>

	<section class="container section phone-only" aria-labelledby="why-heading">
		<h2 id="why-heading">Why software instead of run files?</h2>
		<ul class="reasons">
			{#each reasons as reason (reason.title)}
				<li>
					<span class="reason-icon"><Icon path={reason.icon} /></span>
					<div>
						<h3>{reason.title}</h3>
						<p>{reason.text}</p>
					</div>
				</li>
			{/each}
		</ul>
	</section>

	<div class="wide-only">{@render featured('featured-heading')}</div>

	<section class="container section" id="how" aria-labelledby="how-heading">
		<div class="section-head">
			<div>
				<h2 id="how-heading">How a submission works</h2>
				<p class="wide-only">
					The test data stays with us. Because we keep your software, your experiment can be rerun
					long after the task has ended.
				</p>
			</div>
		</div>
		<HowItWorks />
		<div class="actions wide-only">
			<CtaLink variant="outlined" href={DOCS}>Read the documentation</CtaLink>
		</div>
	</section>

	<section class="container section phone-only" aria-labelledby="roles-heading">
		<h2 id="roles-heading">Who uses TIRA</h2>
		<div class="roles">
			<div class="role">
				<h3><Icon path={groups} />Participants</h3>
				<p>Submit to a task and see where your system ends up compared to other teams.</p>
			</div>
			<div class="role alt">
				<h3><Icon path={assignment} />Organizers</h3>
				<p>Host a shared task and have the submissions evaluated on your private test data.</p>
			</div>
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
			<div class="actions wide-only">
				<CtaLink variant="light" href={resolve('/tasks')}>Browse tasks</CtaLink>
			</div>
			<div class="actions phone-only">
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
		color: var(--color-primary-dark);
		font-size: 2rem;
		line-height: 2.5rem;
		letter-spacing: -0.025rem;
	}

	/* Hero. */
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 3rem 4rem;
		padding-block: 4rem 4.5rem;
	}

	.intro {
		flex: 1 1 30rem;
		min-width: 0;
	}

	h1 {
		margin: 0;
		color: var(--color-primary-dark);
		font-size: 3.5rem;
		line-height: 4rem;
		letter-spacing: -0.0875rem;
	}

	.lead {
		max-width: 34rem;
		margin: 1.25rem 0 0;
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
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.numbers.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
		margin-top: 1.625rem;
	}

	.numbers.cards li {
		padding: 0.75rem;
		border-radius: 1.25rem;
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

	.shortcuts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(17.5rem, 1fr));
		gap: 1.25rem;
		margin: 1.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.shortcuts a {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.25rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.5rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		text-decoration: none;
	}

	.shortcuts a:hover {
		border-color: var(--color-primary);
		background: rgb(31 79 163 / 0.03);
	}

	.shortcuts b {
		display: block;
		font-size: 1.125rem;
		line-height: 1.5rem;
	}

	.shortcut-text {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	.shortcut-icon,
	.reason-icon {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.go {
		display: flex;
		margin-left: auto;
		color: var(--color-text-muted);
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

		.actions :global(.cta) {
			flex: 1 1 100%;
		}

		h2 {
			font-size: 1.5rem;
			line-height: 1.875rem;
			margin-bottom: 0.875rem;
		}

		h2.large {
			font-size: 1.875rem;
			line-height: 2.25rem;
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

		.reasons {
			display: grid;
			gap: 1.375rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}

		.reasons li {
			display: grid;
			grid-template-columns: 3rem 1fr;
			gap: 0 1rem;
		}

		.reason-icon {
			border-radius: 1rem;
			background: var(--color-primary-dark);
			color: var(--color-accent-on-dark);
		}

		.reasons h3 {
			margin: 0;
			font-size: 1.1875rem;
			line-height: 1.625rem;
		}

		.reasons p {
			margin: 0.125rem 0 0;
			color: var(--color-text-muted);
			font-size: 0.9375rem;
			line-height: 1.4375rem;
		}

		.roles {
			display: grid;
			gap: 0.75rem;
		}

		.role {
			padding: 1.25rem;
			border-radius: 1.5rem;
			background: var(--color-surface-mid);
		}

		.role.alt {
			border: 1px solid var(--color-outline-variant);
			background: var(--color-surface-raised);
		}

		.role h3 {
			display: flex;
			align-items: center;
			gap: 0.625rem;
			margin: 0;
			font-size: 1.25rem;
			line-height: 1.625rem;
		}

		.role h3 :global(svg) {
			color: var(--color-primary);
		}

		.role p {
			margin: 0.5rem 0 0.375rem;
			color: var(--color-text-muted);
			font-size: 0.9375rem;
			line-height: 1.4375rem;
		}

		.role :global(.cta) {
			margin-left: -1rem;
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
