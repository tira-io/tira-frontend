<!--
	@component
	The four steps from a task to the leaderboard: a panel of two or four columns, depending on the
	space it gets, and a timeline on phones. One list for both, so the content is the same everywhere.
-->
<script lang="ts">
	const steps = [
		{
			title: 'Pick a task',
			text: 'Read the task page: which datasets there are, how submissions are evaluated and what the deadlines are.'
		},
		{
			title: 'Submit your software',
			text: 'Connect a Git repository, upload a Docker image or submit a model. The documentation explains each option.'
		},
		{
			title: 'TIRA evaluates it',
			text: 'Your software is run on the test data. You do not get to see that data, only the output and the scores.'
		},
		{
			title: 'Check the leaderboard',
			text: 'Your scores show up next to those of the other teams. The run is archived, so it can be repeated later.'
		}
	];
</script>

<div class="steps">
	<ol>
		{#each steps as step, index (step.title)}
			<li>
				<span class="number" aria-hidden="true">{index + 1}</span>
				<h3>{step.title}</h3>
				<p>{step.text}</p>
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

		h3 {
			font-size: 1.125rem;
			line-height: 1.625rem;
		}

		p {
			margin-top: 0.125rem;
			font-size: 0.9375rem;
			line-height: 1.375rem;
		}
	}
</style>
