<script lang="ts">
	import webisLogo from '#lib/assets/logos/webis-logo.png';
	import Icon from '../icons/Icon.svelte';
	import { bluesky, github, x, youtube } from '../icons/icons.ts';

	/** The page uses the full width: the footer then lines up with its content. */
	let { fluid = false }: { fluid?: boolean } = $props();

	const year = new Date().getFullYear();

	/** The profiles of the Webis Group, as in the footer of webis.de. */
	const profiles = [
		{ name: 'GitHub', href: 'https://github.com/webis-de', icon: github },
		{ name: 'Bluesky', href: 'https://bsky.app/profile/webis.de', icon: bluesky },
		{ name: 'X', href: 'https://x.com/webis_de', icon: x },
		{ name: 'YouTube', href: 'https://www.youtube.com/webis', icon: youtube }
	];
</script>

<footer>
	<div class={['inner container', { 'container--fluid': fluid }]}>
		<div class="webis-brand">
			<img class="webis-logo" src={webisLogo} alt="" width="32" height="32" />
			<a class="webis" href="https://webis.de" rel="external noreferrer">webis.de</a>
		</div>

		<!-- The footer of webis.de, in the style of this page. -->
		<ul class="group" aria-label="Webis Group">
			<li>© {year} <a href="https://webis.de" rel="external noreferrer">Webis Group</a></li>
			<li>
				<ul class="profiles" aria-label="Profiles of the Webis Group">
					{#each profiles as profile (profile.name)}
						<li>
							<a
								href={profile.href}
								rel="external noreferrer"
								aria-label={profile.name}
								title={profile.name}
							>
								<Icon path={profile.icon} size={16} />
							</a>
						</li>
					{/each}
				</ul>
			</li>
			<li><a href="https://webis.de/people.html" rel="external noreferrer">Contact</a></li>
			<li>
				<a href="https://webis.de/legal.html" rel="external noreferrer">
					Impressum / Terms / Privacy
				</a>
			</li>
		</ul>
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

	ul {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* On the right, like the footer of webis.de, with a dot between its parts. */
	.group {
		gap: 0.25rem 0.75rem;
		margin-left: auto;
	}

	.group > li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.group > li + li::before {
		content: '•';
	}

	.profiles {
		gap: 0.75rem;
	}

	.profiles li,
	.profiles a {
		display: flex;
	}

	.profiles a {
		padding: 0.125rem;
	}

	.profiles a:hover {
		text-decoration: none;
	}

	@media (width < 760px) {
		footer {
			margin-top: 1.5rem;
		}

		.inner {
			padding-block: 0.75rem;
			gap: 0.5rem 1.25rem;
		}

		.group {
			margin-left: 0;
		}
	}
</style>
