<!--
	@component
	A large link styled as a button, for calls to action on the start page. Internal pages take a
	`resolve()`d path; other sites are marked `rel="external"`.
-->
<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		href,
		icon,
		trailingIcon,
		variant = 'filled',
		size = 'regular',
		children
	}: {
		/** A `resolve()`d path, an in-page anchor (`#how`) or an http(s) URL of another site. */
		href: ResolvedPathname | `#${string}` | `https://${string}`;
		/** SVG path of a 24x24 icon before the label. */
		icon?: string;
		/** SVG path of a 24x24 icon after the label, e.g. an arrow. */
		trailingIcon?: string;
		/** `light` and `ghost` are for dark backgrounds. */
		variant?: 'filled' | 'outlined' | 'text' | 'light' | 'ghost';
		/** `large` is the one main action of a phone screen. */
		size?: 'regular' | 'large';
		children: Snippet;
	} = $props();

	const external = $derived(href.startsWith('https://'));
</script>

<!-- The type of `href` admits only resolve()d paths, anchors and other sites. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a
	class="cta {variant} {size}"
	class:icon-start={icon}
	{href}
	rel={external ? 'external noopener' : undefined}
>
	{#if icon}<Icon path={icon} size={22} />{/if}
	{@render children()}
	{#if trailingIcon}<Icon path={trailingIcon} size={22} />{/if}
</a>

<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		height: 3rem;
		padding: 0 1.625rem;
		border: 1px solid transparent;
		border-radius: 1.5rem;
		font-size: 1rem;
		font-weight: 600;
		white-space: nowrap;
		text-decoration: none;
	}

	.cta:hover {
		text-decoration: none;
	}

	.icon-start {
		padding-left: 1.25rem;
	}

	.filled {
		background: var(--color-primary);
		color: var(--color-on-dark);
	}

	.filled:hover {
		background: var(--color-primary-hover);
		box-shadow: 0 1px 4px rgb(16 38 74 / 0.35);
	}

	.outlined {
		border-color: var(--color-outline);
		color: var(--color-primary);
	}

	.outlined:hover {
		background: rgb(31 79 163 / 0.08);
	}

	.text {
		height: 2.75rem;
		padding: 0 1rem;
		color: var(--color-primary);
	}

	.text:hover {
		background: rgb(31 79 163 / 0.1);
	}

	.light {
		background: var(--color-surface-raised);
		color: var(--color-primary-dark);
	}

	.light:hover {
		background: #e8eefa;
	}

	.ghost {
		border-color: rgb(255 255 255 / 0.55);
		color: var(--color-on-dark);
	}

	.ghost:hover {
		background: rgb(255 255 255 / 0.1);
	}

	.light,
	.ghost {
		--focus-ring: var(--color-accent-on-dark);
	}

	.large {
		height: 4rem;
		border-radius: 2rem;
		font-size: 1.125rem;
		box-shadow: 0 6px 16px rgb(31 79 163 / 0.28);
	}
</style>
