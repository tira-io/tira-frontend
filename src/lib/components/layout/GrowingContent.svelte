<!--
	@component
	Content of a `container--fluid` page that is as wide as its tables need: at least the usual
	`--content-max-width`, and wider, up to the whole screen, before text in a table has to wrap or
	be shortened. Everything inside gets the same width, so e.g. buttons still end where the table does.

	It does not become narrower again when a filter leaves only short rows: the controls at its end
	would move away from the pointer.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();

	let widest = $state(0);

	function watchWidth(element: HTMLElement) {
		const observer = new ResizeObserver(() => {
			widest = Math.max(widest, element.offsetWidth);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}
</script>

<div class="growing" style:--widest="{widest}px" {@attach watchWidth}>
	{@render children()}
</div>

<style>
	.growing {
		width: fit-content;
		min-width: min(100%, max(var(--content-max-width), var(--widest)));
		max-width: 100%;
	}

	/*
	 * The parts inside fill this width instead of stopping at the usual one. Set on them, not here:
	 * the minimum width above still needs the usual value.
	 */
	.growing > :global(*) {
		--content-max-width: 100%;
	}
</style>
