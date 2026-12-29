import type { DataSourceKind } from './config.ts';

/**
 * What a data source normally provides, beyond the required fields of the model. Pages use it only
 * to shape loading placeholders (e.g. reserve the Submissions column), so the skeleton matches the
 * page that follows. Once the data is there, pages decide from the data itself.
 *
 * Keep in sync with the adapters; their tests check it.
 */
export interface SourceFeatures {
	/** `Task.submissionCount` is set. */
	readonly submissionCounts: boolean;
	/** Some tasks can be `featured`. */
	readonly featuredTasks: boolean;
	/** `PlatformStatistics.publicSystemCount` is set. */
	readonly publicSystemCount: boolean;
}

export const SOURCE_FEATURES: Readonly<Record<DataSourceKind, SourceFeatures>> = {
	file: { submissionCounts: true, featuredTasks: true, publicSystemCount: true },
	legacy: { submissionCounts: true, featuredTasks: true, publicSystemCount: true },
	// The v1 task has no counts.
	v1: { submissionCounts: false, featuredTasks: true, publicSystemCount: true }
};
