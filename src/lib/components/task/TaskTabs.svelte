<!--
	@component
	The views of a task. They are pages with their own URL, so they are links, not ARIA tabs.
	The selected dataset is kept when switching between leaderboard and compare. Admins and the
	task's organizers also get the Admin view.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { adminPanel, barChart, compare, database } from '#lib/components/icons/icons.ts';

	let {
		taskId,
		admin = false
	}: {
		taskId: string;
		/** Show the Admin view: the viewer administers the task. */
		admin?: boolean;
	} = $props();

	const dataset = $derived(page.params.dataset);
	const tabs = $derived([
		{
			label: 'Leaderboard',
			icon: barChart,
			href: dataset
				? resolve('/tasks/[id]/leaderboard/[dataset]', { id: taskId, dataset })
				: resolve('/tasks/[id]', { id: taskId }),
			current: ['/tasks/[id]', '/tasks/[id]/leaderboard/[dataset]'].includes(page.route.id ?? '')
		},
		{
			label: 'Compare',
			icon: compare,
			href: resolve('/tasks/[id]/compare/[[dataset]]', { id: taskId, dataset }),
			current: page.route.id === '/tasks/[id]/compare/[[dataset]]'
		},
		{
			label: 'Datasets',
			icon: database,
			href: resolve('/tasks/[id]/datasets', { id: taskId }),
			current: page.route.id === '/tasks/[id]/datasets'
		},
		...(admin
			? [
					{
						label: 'Admin',
						icon: adminPanel,
						href: resolve('/tasks/[id]/admin', { id: taskId }),
						current: page.route.id?.startsWith('/tasks/[id]/admin') ?? false
					}
				]
			: [])
	]);
</script>

<nav aria-label="Task views" class={{ four: admin }}>
	<ul>
		{#each tabs as tab (tab.label)}
			<li>
				<a href={tab.href} aria-current={tab.current ? 'page' : undefined}>
					<Icon path={tab.icon} size={18} />
					{tab.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	nav {
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--color-outline-variant);
		/* Wider than this, the tabs would be far from the content on large screens. */
		max-width: var(--content-max-width);
		overflow-x: auto;
	}

	ul {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 0.75rem;
		border-bottom: 3px solid transparent;
		color: var(--color-text-muted);
		font-weight: 600;
		white-space: nowrap;
		text-decoration: none;
	}

	a:hover {
		color: var(--color-text);
		background: var(--color-surface-low);
	}

	a[aria-current='page'] {
		border-bottom-color: var(--color-primary);
		color: var(--color-primary);
	}

	/* Three views fit next to each other on a 375px phone; four only without their icons. */
	@media (width < 760px) {
		ul {
			gap: 0;
		}

		a {
			gap: 0.25rem;
			padding-inline: 0.5rem;
		}

		.four a :global(svg) {
			display: none;
		}
	}
</style>
