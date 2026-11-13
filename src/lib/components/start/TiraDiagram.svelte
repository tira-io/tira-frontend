<!--
	@component
	What TIRA is, as a diagram: participants submit software, organizers create tasks and private
	datasets, and TIRA runs the software on those datasets, which only TIRA can read from its vault.
	Scores go back to the participants, never the data.

	The diagram builds up once: first the parties, then the connections between them. Then it stays
	still. Only CSS: it works in prerendered pages without JavaScript, and with reduced motion it is
	shown complete right away.
-->
<script lang="ts">
	import tiraLogo from '#lib/assets/logos/tira-logo.svg';

	const titleId = $props.id();

	/** Material "person" icon, 24x24. */
	const PERSON =
		'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z';
	/** Material "assignment" icon, 24x24. */
	const TASK =
		'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z';
	/** Material "lock" icon, 24x24. */
	const LOCK =
		'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z';

	/**
	 * The connections, in the order they are drawn. `head` is the arrowhead at the end of `path`;
	 * `label` sits on a pill at `at`.
	 */
	const flows = [
		{
			id: 'reads',
			path: 'M440 220 L478 220',
			head: '478,214 489,220 478,226',
			label: 'reads',
			at: [464, 200],
			delay: 0.9
		},
		{
			id: 'software',
			path: 'M212 104 C252 104 250 190 279 190',
			head: '279,184 290,190 279,196',
			label: 'Software',
			at: [250, 147],
			delay: 1.15
		},
		{
			id: 'tasks',
			path: 'M212 336 C252 336 250 250 279 250',
			head: '279,244 290,250 279,256',
			label: 'Tasks',
			at: [250, 293],
			delay: 1.35
		},
		{
			id: 'datasets',
			path: 'M212 384 C556 384 556 384 556 311',
			head: '550,311 556,300 562,311',
			label: 'Private datasets',
			at: [400, 384],
			delay: 1.55
		},
		{
			id: 'scores',
			path: 'M350 140 C350 64 280 64 223 64',
			head: '223,58 212,64 223,70',
			label: 'Scores',
			at: [308, 74],
			delay: 2
		}
	] as const;

	/** A pill wide enough for the text (about 6.4 units per character at 11px). */
	const pillWidth = (text: string) => Math.round(text.length * 6.4 + 18);
</script>

<svg
	class="diagram"
	viewBox="0 0 640 440"
	role="img"
	aria-labelledby="{titleId}-title {titleId}-desc"
>
	<title id="{titleId}-title">How TIRA works</title>
	<desc id="{titleId}-desc">
		Participants submit software to TIRA. Organizers create tasks for TIRA and put private datasets
		into a vault. TIRA reads the datasets from the vault, runs the software on them and sends the
		scores back to the participants, never the data.
	</desc>

	<!-- Connections first, so the boxes cover their ends. -->
	{#each flows as flow (flow.id)}
		<g class="flow" class:back={flow.id === 'scores'} style:--delay="{flow.delay}s">
			<path class="line" d={flow.path} pathLength="1" />
			<polygon class="head" points={flow.head} />
			<g class="label">
				<rect
					x={flow.at[0] - pillWidth(flow.label) / 2}
					y={flow.at[1] - 11}
					width={pillWidth(flow.label)}
					height="22"
					rx="11"
				/>
				<text x={flow.at[0]} y={flow.at[1]}>{flow.label}</text>
			</g>
		</g>
	{/each}

	<!-- Participants -->
	<g class="node" style:--delay="0s">
		<rect class="card" x="16" y="24" width="196" height="120" rx="20" />
		{#each [0, 1, 2] as index (index)}
			<g transform="translate({36 + index * 34} 40)">
				<circle class="avatar" cx="15" cy="15" r="15" />
				<path class="avatar-icon" d={PERSON} transform="translate(5 5) scale(0.833)" />
			</g>
		{/each}
		<text class="title" x="36" y="100">Participants</text>
		<text class="subtitle" x="36" y="120">Submit their software</text>
	</g>

	<!-- Organizers -->
	<g class="node" style:--delay="0.15s">
		<rect class="card" x="16" y="296" width="196" height="120" rx="20" />
		{#each [0, 1, 2] as index (index)}
			<g transform="translate({36 + index * 34} 312)">
				<circle class="avatar" cx="15" cy="15" r="15" />
				<path class="avatar-icon" d={PERSON} transform="translate(5 5) scale(0.833)" />
			</g>
		{/each}
		<text class="title" x="36" y="372">Organizers</text>
		<text class="subtitle" x="36" y="392">Create tasks and datasets</text>
	</g>

	<!-- TIRA -->
	<g class="node tira" style:--delay="0.35s">
		<rect class="tira-box" x="290" y="140" width="150" height="160" rx="22" />
		<image href={tiraLogo} x="341" y="156" width="48" height="48" />
		<text class="tira-name" x="365" y="232">TIRA</text>
		<text class="tira-text" x="365" y="256">Runs the software</text>
		<text class="tira-text" x="365" y="274">on hidden data</text>
	</g>

	<!-- Vault -->
	<g class="node" style:--delay="0.55s">
		<rect class="vault" x="488" y="140" width="136" height="160" rx="18" />
		<rect class="vault-door" x="500" y="152" width="112" height="78" rx="12" />
		<circle class="dial" cx="556" cy="191" r="26" />
		<circle class="dial-inner" cx="556" cy="191" r="18" />
		<path class="dial-icon" d={LOCK} transform="translate(546 181) scale(0.833)" />
		<text class="title center" x="556" y="256">Vault</text>
		<text class="subtitle center" x="556" y="274">Private evaluation</text>
		<text class="subtitle center" x="556" y="290">data, read by TIRA</text>
	</g>
</svg>

<style>
	.diagram {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		font-family: inherit;
	}

	/* Parties. */
	.card {
		fill: var(--color-surface-raised);
		stroke: var(--color-outline-variant);
	}

	.avatar {
		fill: var(--color-primary-container);
	}

	.avatar-icon {
		fill: var(--color-on-primary-container);
	}

	.avatar.alt {
		fill: var(--color-primary);
	}

	.avatar-icon.alt {
		fill: var(--color-on-dark);
	}

	.title {
		fill: var(--color-text);
		font-size: 16px;
		font-weight: 700;
	}

	.subtitle {
		fill: var(--color-text-muted);
		font-size: 12px;
	}

	.center {
		text-anchor: middle;
	}

	/* TIRA. */
	.tira-box {
		fill: var(--color-primary-dark);
		filter: drop-shadow(0 8px 16px rgb(16 38 74 / 0.25));
	}

	.tira-name {
		fill: var(--color-on-dark);
		font-size: 22px;
		font-weight: 700;
		letter-spacing: 0.5px;
		text-anchor: middle;
	}

	.tira-text {
		fill: var(--color-on-dark-muted);
		font-size: 12px;
		text-anchor: middle;
	}

	/* Vault: a safe with a door and a dial. */
	.vault {
		fill: var(--color-surface-mid);
		stroke: var(--color-outline);
		stroke-width: 1.5;
	}

	.vault-door {
		fill: var(--color-surface-raised);
		stroke: var(--color-outline-variant);
	}

	.dial {
		fill: var(--color-primary-dark);
	}

	.dial-inner {
		fill: none;
		stroke: var(--color-accent-on-dark);
		stroke-width: 2;
		stroke-dasharray: 3 4;
	}

	.dial-icon {
		fill: var(--color-accent-on-dark);
	}

	/* Connections. */
	.line {
		fill: none;
		stroke: var(--color-primary);
		stroke-width: 2.5;
		stroke-linecap: round;
	}

	.head {
		fill: var(--color-primary);
	}

	/* Scores go back: lighter, the way back to the participants. */
	.back .line {
		stroke: var(--color-outline);
	}

	.back .head {
		fill: var(--color-outline);
	}

	.label rect {
		fill: var(--color-surface-raised);
		stroke: var(--color-primary-container);
	}

	.label text {
		fill: var(--color-primary);
		font-size: 11px;
		font-weight: 600;
		text-anchor: middle;
		dominant-baseline: central;
	}

	.back .label text {
		fill: var(--color-text-muted);
	}

	/* Building up once: the parties appear, then the connections are drawn. */
	.node {
		transform-box: fill-box;
		transform-origin: center;
		animation: appear 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) var(--delay) both;
	}

	.line {
		stroke-dasharray: 1;
		animation: draw 0.55s ease-out var(--delay) both;
	}

	.head,
	.label {
		animation: fade 0.25s ease-out calc(var(--delay) + 0.45s) both;
	}

	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.96);
		}
	}

	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.node,
		.line,
		.head,
		.label {
			animation: none;
		}
	}
</style>
