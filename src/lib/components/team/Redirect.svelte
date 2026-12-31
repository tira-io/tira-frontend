<!-- Replaces the current history entry by `href` as soon as it is shown. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';

	let { href }: { href: ResolvedPathname } = $props();

	$effect(() => {
		void goto(href, { replaceState: true });
	});
</script>
