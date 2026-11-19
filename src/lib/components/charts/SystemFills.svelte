<!--
	@component
	SVG patterns that fill the bars and legend swatches of compared systems: their color, solid or
	hatched with white lines so the systems stay apart in grayscale print. Use `systemFill` to refer
	to them.
-->
<svelte:options namespace="svg" />

<script lang="ts" module>
	import { systemColor, systemHatch } from '#lib/leaderboard/compare.ts';

	/** The fill of the system in `slot`, inside an SVG with `<SystemFills {uid} slots={…}>`. */
	export function systemFill(uid: string, slot: number): string {
		return systemHatch(slot) === 'solid' ? systemColor(slot) : `url(#${uid}-fill-${slot})`;
	}
</script>

<script lang="ts">
	let { uid, font, slots }: { uid: string; font: number; slots: readonly number[] } = $props();

	const size = $derived(font * 0.5);
	const hatched = $derived([...new Set(slots)].filter((slot) => systemHatch(slot) !== 'solid'));
</script>

<defs>
	{#each hatched as slot (slot)}
		{@const hatch = systemHatch(slot)}
		<pattern
			id="{uid}-fill-{slot}"
			patternUnits="userSpaceOnUse"
			width={size}
			height={size}
			patternTransform="rotate(45)"
		>
			<rect width={size} height={size} fill={systemColor(slot)} />
			<line x1="0" y1="0" x2="0" y2={size} stroke="#ffffff" stroke-width={size * 0.3} />
			{#if hatch === 'cross'}
				<line x1="0" y1="0" x2={size} y2="0" stroke="#ffffff" stroke-width={size * 0.3} />
			{/if}
		</pattern>
	{/each}
</defs>
