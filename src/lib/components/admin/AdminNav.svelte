<!--
	@component
	The sections of an area of a task (Admin, the team's Submissions): a column beside the content,
	a row of pills on phones.
	Each section can show a count, so what needs attention is visible from every section: counts
	that ask for action (runs to review, jobs running) are tinted, others are muted.
-->
<script module lang="ts">
	import type { ResolvedPathname } from '$app/types';

	export interface AdminNavItem {
		readonly label: string;
		readonly icon: string;
		readonly href: ResolvedPathname;
		readonly current: boolean;
		/** `undefined` while loading; `null` for a section without a count. */
		readonly count?: number | null;
		/** The count asks the organizer to act when it is above zero. */
		readonly attention?: boolean;
		/** Spoken after the count, e.g. "runs to review". */
		readonly countLabel?: string;
	}
</script>

<script lang="ts">
	import Icon from '../icons/Icon.svelte';

	let {
		groups,
		label = 'Admin sections'
	}: {
		groups: readonly { title: string; items: readonly AdminNavItem[] }[];
		/** Name of the navigation for assistive technology. */
		label?: string;
	} = $props();

	const id = $props.id();
</script>

<nav class="rail" aria-label={label}>
	{#each groups as group, groupIndex (group.title)}
		<div class="group">
			<h2 class="group-title" id="{id}-{groupIndex}">{group.title}</h2>
			<ul aria-labelledby="{id}-{groupIndex}">
				{#each group.items as item (item.href)}
					<li>
						<a href={item.href} aria-current={item.current ? 'page' : undefined}>
							<Icon path={item.icon} size={20} />
							<span class="label">{item.label}</span>
							{#if item.count === undefined}
								<span class="count loading" aria-hidden="true"></span>
							{:else if item.count !== null}
								<span
									class={['count', { attention: item.attention && item.count > 0 }]}
									aria-hidden="true"
								>
									{item.count}
								</span>
								<span class="sr-only">({item.count} {item.countLabel ?? ''})</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</nav>

<style>
	.rail {
		position: sticky;
		top: calc(var(--header-height) + 1rem);
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.group-title {
		margin: 0 0 0.25rem;
		padding-inline: 0.875rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.25rem;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.5rem;
		padding: 0.375rem 0.625rem 0.375rem 0.875rem;
		border-radius: 0.75rem;
		color: var(--color-text-muted);
		font-weight: 600;
		text-decoration: none;
	}

	a:hover {
		background: var(--color-surface-low);
		color: var(--color-text);
	}

	/* The bar echoes the underline of the task's tabs: the same marker, turned on its side. */
	a[aria-current='page'] {
		background: var(--color-primary-tint-subtle);
		color: var(--color-primary);
	}

	a[aria-current='page']::before {
		content: '';
		position: absolute;
		inset: 0.5rem auto 0.5rem 0;
		width: 3px;
		border-radius: 0 3px 3px 0;
		background: var(--color-primary);
	}

	.label {
		flex: 1;
		min-width: 0;
	}

	.count {
		min-width: 1.75rem;
		padding: 0 0.4375rem;
		border-radius: 0.75rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		font-weight: 600;
		line-height: 1.375rem;
		text-align: center;
	}

	.count.attention {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.count.loading {
		width: 1.75rem;
		height: 0.75rem;
		background: var(--color-surface-mid);
	}

	/* Tablets and phones: one row of pills above the content; the group titles stay for screen readers. */
	@media (width < 1024px) {
		.rail {
			position: static;
			flex-direction: row;
			gap: 0.375rem;
			margin-inline: calc(-1 * var(--container-padding));
			padding: 0 var(--container-padding) 0.25rem;
			overflow-x: auto;
			scrollbar-width: none;
		}

		.group-title {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		ul {
			flex-direction: row;
			gap: 0.375rem;
		}

		a {
			gap: 0.375rem;
			min-height: 2.25rem;
			padding: 0.25rem 0.5rem 0.25rem 0.75rem;
			border: 1px solid var(--color-outline-variant);
			border-radius: 1.125rem;
			white-space: nowrap;
		}

		a[aria-current='page'] {
			border-color: var(--color-primary);
		}

		a[aria-current='page']::before {
			display: none;
		}
	}
</style>
