<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import tiraLogo from '#lib/assets/logos/tira-logo.svg';
	import { onMount } from 'svelte';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { search } from '#lib/components/icons/icons.ts';
	import SearchBox from '#lib/components/search/SearchBox.svelte';
	import { getSearchService, isStatic } from '#lib/data/index.ts';
	import { DOCS_URL, FORUM_URL } from '#lib/links.ts';
	import { returnPathOf, session } from '#lib/session/session.svelte.ts';
	import AccountMenu from './AccountMenu.svelte';

	let {
		fluid = false
	}: {
		/** The page uses the full width: the logo then lines up with its content, not a centred column. */
		fluid?: boolean;
	} = $props();

	/** Signing in returns to this page; from the sign-in page itself, to the start page. */
	function loginHref() {
		const onLoginPage = page.url.pathname === resolve('/login');
		return session.loginHref(onLoginPage ? resolve('/') : returnPathOf(page.url));
	}

	/** The field shows the query of the search page. In the browser only: pages are prerendered. */
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});
	const query = $derived(
		mounted && page.url.pathname === resolve('/search')
			? (page.url.searchParams.get('q') ?? '')
			: ''
	);

	const navItems = [
		{ label: 'Tasks', href: '/tasks' },
		{ label: 'Datasets', href: '/datasets' },
		{ label: 'Events', href: '/events' }
	] as const;

	const isCurrent = (href: (typeof navItems)[number]['href']) => {
		const path = resolve(href);
		return page.url.pathname === path || page.url.pathname.startsWith(path + '/');
	};
</script>

<header>
	<div class={['inner container', { 'container--fluid': fluid }]}>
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
			<a href={FORUM_URL} rel="external noreferrer">Forum</a>
			<a href={DOCS_URL} rel="external noreferrer">Docs</a>
		</nav>

		<div class="search"><SearchBox {query} service={getSearchService} /></div>
		<!-- On phones: there is no room for the field, so the search page has it. -->
		<a class="search-link" href={resolve('/search')} aria-label="Search">
			<Icon path={search} size={24} />
		</a>

		<div class="account">
			<AccountMenu
				viewer={session.viewer}
				{loginHref}
				apiKeysHref={isStatic ? undefined : resolve('/api-keys')}
				onlogout={() => session.logout()}
			/>
		</div>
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

	.search-link {
		display: none;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		margin-left: auto;
		border-radius: 50%;
		color: inherit;
	}

	.search-link:hover {
		background: rgb(255 255 255 / 0.1);
	}

	.account {
		display: flex;
		flex: none;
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

		.search-link {
			display: flex;
		}
	}
</style>
