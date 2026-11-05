<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		href,
		children,
		...rest
	}: Omit<HTMLAnchorAttributes, 'href' | 'children'> & {
		href: ResolvedPathname;
		children: Snippet;
	} = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a {href} {...rest}>{@render children()}</a>
