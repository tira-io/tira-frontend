/**
 * The form that describes an uploaded run (`SubmissionOptions.runFields`): checking the answers and
 * finding the name of the run in them.
 */
import type { UploadField } from '#lib/data/model.ts';

/** The answers by field name; every field has one, empty until it is filled in. */
export type RunAnswers = Record<string, string>;

export function emptyAnswers(fields: readonly UploadField[]): RunAnswers {
	return Object.fromEntries(fields.map(({ name }) => [name, '']));
}

/** Longer labels, usually whole questions, do not fit into a field. */
const MAX_LABEL = 40;

/** The label inside the field; if it is shortened, the whole text belongs below the field. */
export function shortLabel(label: string): string {
	return label.length <= MAX_LABEL ? label : `${label.slice(0, MAX_LABEL - 1).trimEnd()}…`;
}

/** What is wrong with an answer, as an instruction; `undefined` if nothing is. */
export function answerError(field: UploadField, answer: string): string | undefined {
	const { type, required, minLength = 0, maxLength = Infinity } = field;
	const label = shortLabel(field.label);
	const value = answer.trim();
	if (!value) {
		if (!required) return undefined;
		return type === 'select' ? `Choose an option for "${label}".` : `Fill in "${label}".`;
	}
	if (type === 'number' && !Number.isFinite(Number(value))) return `"${label}" must be a number.`;
	if (value.length < minLength || value.length > maxLength) {
		return maxLength === Infinity
			? `"${label}" needs at least ${minLength} characters.`
			: `"${label}" must have ${minLength} to ${maxLength} characters.`;
	}
	return undefined;
}

/** The first problem in the order of the form. */
export function firstAnswerError(
	fields: readonly UploadField[],
	answers: RunAnswers
): string | undefined {
	for (const field of fields) {
		const error = answerError(field, answers[field.name] ?? '');
		if (error) return error;
	}
	return undefined;
}

/** The name of the run: its ID, or else the first answer. The backend names the upload after it. */
export function runNameOf(fields: readonly UploadField[], answers: RunAnswers): string {
	const named = answers['run_id']?.trim() || answers['display_name']?.trim();
	return named || fields.map(({ name }) => answers[name]?.trim()).find((answer) => answer) || '';
}
