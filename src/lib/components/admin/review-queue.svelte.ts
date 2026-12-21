/**
 * The runs that wait for a review, per dataset, as the Reviews section lists them below each
 * dataset. Each dataset's list loads the first time it is shown and is shared by everything that
 * shows it (the table row and the card of the same dataset).
 */
import type { LeaderboardEntry, TaskId } from '#lib/data/model.ts';
import type { RunService } from '#lib/data/run-service.ts';
import { isSignedOut } from './failure.ts';
import { Resource } from './resource.svelte.ts';

export class ReviewQueue {
	readonly taskId: TaskId;
	readonly #service: () => Promise<RunService>;
	readonly #onsignedout: () => void;
	/**
	 * Not reactive on purpose: `of()` adds entries while a template renders, where changing state is
	 * not allowed, and each `Resource` is reactive itself.
	 */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- see above
	readonly #runs = new Map<string, Resource<readonly LeaderboardEntry[]>>();

	constructor(taskId: TaskId, service: () => Promise<RunService>, onsignedout = () => {}) {
		this.taskId = taskId;
		this.#service = service;
		this.#onsignedout = onsignedout;
	}

	/** The runs of the dataset to review; not loaded until `ensure()` or `load()`. */
	of(datasetId: string): Resource<readonly LeaderboardEntry[]> {
		let runs = this.#runs.get(datasetId);
		if (!runs) {
			runs = new Resource(
				async () => (await this.#service()).listUnreviewedRuns(this.taskId, datasetId),
				(reason) => {
					if (isSignedOut(reason)) this.#onsignedout();
				}
			);
			this.#runs.set(datasetId, runs);
		}
		return runs;
	}

	/** Loads the datasets' lists again that were loaded before, e.g. after the counts changed. */
	reloadLoaded(): void {
		for (const runs of this.#runs.values()) {
			if (runs.status.kind !== 'idle') void runs.load();
		}
	}
}
