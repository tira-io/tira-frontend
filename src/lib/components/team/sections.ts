/** The sections of the Submissions area and what is submitted in them. */
import type { SubmissionChannel } from '#lib/data/model.ts';

export const SECTION_OF_CHANNEL = {
	docker: '/tasks/[id]/submissions/[team]',
	code: '/tasks/[id]/submissions/[team]/code',
	runs: '/tasks/[id]/submissions/[team]/uploads'
} as const satisfies Partial<Record<SubmissionChannel, string>>;

export type SubmissionSection = (typeof SECTION_OF_CHANNEL)[keyof typeof SECTION_OF_CHANNEL];

/** Where the Submissions view of a task opens: the first section of something the task accepts. */
export function firstSection(channels: readonly SubmissionChannel[]): SubmissionSection {
	const channel = (['docker', 'code', 'runs'] as const).find((entry) => channels.includes(entry));
	return SECTION_OF_CHANNEL[channel ?? 'docker'];
}
