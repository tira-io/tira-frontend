<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import tiraLogo from '#lib/assets/logos/tira-logo.svg';
	import SearchField from '#lib/components/search/SearchField.svelte';

	let {
		userName = 'Unknown',
		fluid = false
	}: {
		userName?: string;
		/** The page uses the full width: the logo then lines up with its content, not a centred column. */
		fluid?: boolean;
	} = $props();
	const initials = $derived(userName.charAt(0).toUpperCase());

	const navItems = [
		{ label: 'Tasks', href: '/tasks' },
		{ label: 'Datasets', href: '/datasets' },
		{ label: 'Forum', href: '/forum' }
	] as const;

	const isCurrent = (href: (typeof navItems)[number]['href']) => {
		const path = resolve(href);
		return page.url.pathname === path || page.url.pathname.startsWith(path + '/');
	};
</script>

<header>
	<div class="inner container" class:container--fluid={fluid}>
		<a class="brand" href={resolve('/')} aria-label="TIRA home">
			<img class="logo" src={tiraLogo} alt="" width="44" height="41" />
			TIRA
		</a>

		<nav class="nav" aria-label="Main">
			{#each navItems as item (item.href)}
				<a href={resolve(item.href)} aria-current={isCurrent(item.href) ? 'page' : undefined}>
					{item.label}
				</a>
			{/each}
			<a href="https://docs.tira.io/" rel="external noreferrer">Docs</a>
		</nav>

		<form class="search" role="search" action={resolve('/search')}>
			<SearchField label="Search TIRA" placeholder="Search tasks, systems and datasets" clearable />
		</form>

		<button type="button" class="avatar" aria-label="Account menu for {userName}">{initials}</button
		>
	</div>
</header>

<style>
	header {
		--focus-ring: var(--color-accent-on-dark);
		background: var(--color-primary-dark);
		color: var(--color-on-dark-muted);
	}

	.inner {
		display: flex;
		align-items: center;
		gap: 2rem;
		height: var(--header-height);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		color: var(--color-on-dark);
		font-weight: 700;
		font-size: 1.375rem;
		letter-spacing: 0.5px;
		text-decoration: none;
	}

	.logo {
		display: block;
		flex: none;
		width: 2.75rem;
		height: auto;
	}

	.nav {
		display: flex;
		gap: 0.25rem;
		align-self: stretch;
	}

	.nav a {
		position: relative;
		display: flex;
		align-items: center;
		padding-inline: 1rem;
		color: var(--color-on-dark-muted);
		font-weight: 500;
		text-decoration: none;
	}

	.nav a:hover {
		color: var(--color-on-dark);
		background: rgb(255 255 255 / 0.07);
	}

	.nav a[aria-current='page'] {
		color: var(--color-on-dark);
	}

	.nav a[aria-current='page']::after {
		content: '';
		position: absolute;
		inset-inline: 0.75rem;
		bottom: 0;
		height: 3px;
		border-radius: 3px 3px 0 0;
		background: var(--color-accent-on-dark);
	}

	.search {
		margin-left: auto;
		width: min(22.5rem, 100%);
	}

	.avatar {
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		border: 0;
		border-radius: 50%;
		background: var(--color-accent-on-dark);
		color: var(--color-primary-dark);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	@media (width < 1000px) {
		.nav {
			display: none;
		}
	}

	@media (width < 760px) {
		.inner {
			gap: 0.75rem;
		}

		.logo {
			width: 2.25rem;
		}

		.brand {
			font-size: 1.25rem;
			gap: 0.625rem;
		}

		.search {
			display: none;
		}

		.avatar {
			margin-left: auto;
			width: 2.25rem;
			height: 2.25rem;
		}
	}
</style>
