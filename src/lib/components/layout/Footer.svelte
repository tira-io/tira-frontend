<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '../icons/Icon.svelte';
	import { github } from '../icons/icons';
	import webisLogo from '#lib/assets/logos/webis-logo.png';

	/** The page uses the full width: the footer then lines up with its content. */
	let { fluid = false }: { fluid?: boolean } = $props();

	const year = new Date().getFullYear();
</script>

<footer>
	<div class="inner container" class:container--fluid={fluid}>
		<div class="webis-brand">
			<img class="webis-logo" src={webisLogo} alt="" width="32" height="32" />
			<a class="webis" href="https://webis.de" rel="external noreferrer">webis.de</a>
		</div>
		<a href={resolve('/imprint')}>Imprint</a>
		<a href={resolve('/privacy')}>Privacy</a>
		<a class="github" href="https://github.com/tira-io/tira" rel="external noreferrer">
			<Icon path={github} size={20} />
			TIRA on GitHub
		</a>
		<span>© {year} Webis</span>
	</div>
</footer>

<style>
	footer {
		--focus-ring: var(--color-accent-on-dark);
		margin-top: 3rem;
		background: var(--color-primary-dark);
		color: var(--color-on-dark-muted);
		font-size: 0.875rem;
	}

	.inner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.75rem;
		min-height: 4rem;
	}

	a {
		color: var(--color-on-dark-muted);
	}

	a:hover {
		color: var(--color-on-dark);
		text-decoration: underline;
	}

	.webis-brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.webis-logo {
		display: block;
		flex: none;
		width: 2rem;
		height: auto;
	}

	.webis {
		color: var(--color-on-dark);
		font-weight: 600;
	}

	.github {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		margin-left: auto;
	}

	@media (width < 760px) {
		footer {
			margin-top: 1.5rem;
		}

		.inner {
			padding-block: 0.75rem;
			gap: 0.25rem 1.25rem;
		}

		.github {
			display: none;
		}
	}
</style>
