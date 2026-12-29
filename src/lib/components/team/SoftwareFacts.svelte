<!--
	@component
	What a software of the team is, as the old frontend showed it read-only: its description and
	paper, the image and command (fixed for reproducibility, or the settings of a code submission's
	workflow), earlier stages, Hugging Face models, and what each run asks for.
-->
<script lang="ts">
	import type { TeamSoftwareEntry } from '#lib/data/model.ts';

	let {
		software,
		names
	}: {
		software: TeamSoftwareEntry;
		/** Names of the team's software and upload groups, for the earlier stages. */
		names: ReadonlyMap<string, string>;
	} = $props();

	const workflow = $derived(Object.entries(software.workflowConfiguration));
	const flags = $derived(
		[
			software.reRanker && 'Re-ranks other runs',
			software.reRankingInput && 'Output can be re-ranked',
			software.imported && 'Imported from another task'
		].filter((flag): flag is string => !!flag)
	);
</script>

<div class="facts">
	{#if software.description}<p class="description">{software.description}</p>{/if}
	{#if flags.length > 0}
		<ul class="flags" aria-label="Properties">
			{#each flags as flag (flag)}<li>{flag}</li>{/each}
		</ul>
	{/if}
	<dl>
		{#if software.paperUrl}
			<div>
				<dt>Paper</dt>
				<dd>
					<a href={software.paperUrl} rel="external noopener noreferrer" target="_blank">
						{software.paperUrl}
					</a>
				</dd>
			</div>
		{/if}
		{#if software.image}
			<div>
				<dt>Image</dt>
				<dd><code>{software.image}</code></dd>
			</div>
		{/if}
		{#if software.tiraImage && software.tiraImage !== software.image}
			<div>
				<dt>Image in TIRA</dt>
				<dd><code>{software.tiraImage}</code></dd>
			</div>
		{/if}
		{#if software.publicImage && software.publicImage !== software.image}
			<div>
				<dt>Public image</dt>
				<dd><code>{software.publicImage}</code></dd>
			</div>
		{/if}
		{#if workflow.length === 0 && software.command}
			<div>
				<dt>Command</dt>
				<dd><code>{software.command}</code></dd>
			</div>
		{/if}
		{#each workflow as [name, value] (name)}
			<div>
				<dt>{name}</dt>
				<dd><code>{value}</code></dd>
			</div>
		{/each}
		{#if software.inputSoftwareIds.length > 0}
			<div>
				<dt>Earlier stages</dt>
				<dd>{software.inputSoftwareIds.map((id) => names.get(id) ?? id).join(', ')}</dd>
			</div>
		{/if}
		{#if software.huggingFaceModels.length > 0}
			<div>
				<dt>Hugging Face models</dt>
				<dd class="links">
					{#each software.huggingFaceModels as model (model)}
						<a
							href="https://huggingface.co/{model}"
							rel="external noopener noreferrer"
							target="_blank"
						>
							<code>{model}</code>
						</a>
					{/each}
				</dd>
			</div>
		{/if}
		{#if software.environmentVariables.length > 0}
			<div>
				<dt>Variables per run</dt>
				<dd><code>{software.environmentVariables.join(', ')}</code></dd>
			</div>
		{/if}
		{#if software.mounts.length > 0}
			<div>
				<dt>Directories per run</dt>
				<dd><code>{software.mounts.join(', ')}</code></dd>
			</div>
		{/if}
	</dl>
	<p class="note">Image and command cannot be changed, so every run can be reproduced.</p>
</div>

<style>
	.facts {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	p {
		margin: 0;
	}

	.description {
		line-height: 1.5rem;
		white-space: pre-line;
	}

	.flags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.flags li {
		padding: 0.125rem 0.625rem;
		border-radius: 0.75rem;
		background: var(--color-surface-mid);
		font-size: 0.8125rem;
	}

	dl {
		display: grid;
		gap: 0.5rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		gap: 1rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.note {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	@media (width < 600px) {
		dl div {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
	}
</style>
