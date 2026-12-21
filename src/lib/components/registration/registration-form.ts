/**
 * The registration form of a task, as the old frontend's `RegisterForm.vue` has it: what it asks,
 * which answers it requires, and the `TeamRegistration` it sends. Kept apart from the dialog so the
 * rules can be tested without a browser.
 */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';
import type { RegistrationOptions, TeamRegistration } from '#lib/data/model.ts';
import { describeFailure } from '../admin/failure.ts';

/** The choices of "I am", as the old form offers them. */
export const EMPLOYMENT_OPTIONS = [
	'Undergraduate Student',
	'PhD Student',
	'Academic Research',
	'Industry',
	'Private'
] as const;

/** The choices of "I participate for", as the old form offers them. */
export const PARTICIPATION_OPTIONS = [
	'Course',
	'Thesis',
	'Academic Research',
	'Industry Research',
	'Private Interest'
] as const;

/** Answers after which the old form asks for the supervisor or instructor. */
const WITH_INSTRUCTOR: readonly string[] = ['Undergraduate Student', 'Course', 'Thesis'];

/** Like the old form: a team name has 3 to 40 characters. */
export const TEAM_NAME_MIN = 3;
export const TEAM_NAME_MAX = 40;

/** What the user typed, before it is checked. */
export interface RegistrationAnswers {
	teamName: string;
	email: string;
	affiliation: string;
	country: string;
	employment: string;
	participation: string;
	instructorName: string;
	instructorEmail: string;
	/** Further members, one per line: full name, affiliation, country and email of each. */
	members: string;
	questions: string;
}

export type RegistrationErrors = Partial<Record<keyof RegistrationAnswers, string>>;

export function emptyAnswers(email = ''): RegistrationAnswers {
	return {
		teamName: '',
		email,
		affiliation: '',
		country: '',
		employment: '',
		participation: '',
		instructorName: '',
		instructorEmail: '',
		members: '',
		questions: ''
	};
}

/** What the form offers for these options. */
export type RegistrationMode =
	| { readonly kind: 'closed' }
	| { readonly kind: 'pick'; readonly teamNames: readonly string[] }
	| { readonly kind: 'free'; readonly suggestions: readonly string[] };

export function registrationMode(options: RegistrationOptions): RegistrationMode {
	if (!options.restricted) return { kind: 'free', suggestions: options.suggestedTeamNames };
	if (options.suggestedTeamNames.length === 0) return { kind: 'closed' };
	return { kind: 'pick', teamNames: options.suggestedTeamNames };
}

/** Whether the form asks for the instructor, after these answers. */
export function asksForInstructor(
	answers: Pick<RegistrationAnswers, 'employment' | 'participation'>
) {
	return (
		WITH_INSTRUCTOR.includes(answers.employment) || WITH_INSTRUCTOR.includes(answers.participation)
	);
}

/**
 * The problems of the answers, by field; empty if they can be sent. The rules are the old form's:
 * a team name of 3 to 40 characters (one of the names offered, if the task restricts them), an
 * email, affiliation and country. Everything else is optional.
 */
export function validateAnswers(
	answers: RegistrationAnswers,
	mode: RegistrationMode
): RegistrationErrors {
	const errors: RegistrationErrors = {};
	const teamName = answers.teamName.trim();
	if (!teamName) errors.teamName = 'Enter a team name.';
	else if (mode.kind === 'pick' && !mode.teamNames.includes(teamName)) {
		errors.teamName = 'Choose one of the teams the organizers listed.';
	} else if (teamName.length < TEAM_NAME_MIN) {
		errors.teamName = `The team name needs at least ${TEAM_NAME_MIN} characters.`;
	} else if (teamName.length > TEAM_NAME_MAX) {
		errors.teamName = `The team name can have at most ${TEAM_NAME_MAX} characters.`;
	} else if (!/[\p{L}\p{N}]/u.test(teamName)) {
		errors.teamName = 'The team name needs letters or digits.';
	}

	const email = answers.email.trim();
	if (!email) errors.email = 'Enter your email address.';
	else if (!isEmail(email)) errors.email = 'Enter a valid email address.';

	if (!answers.affiliation.trim()) errors.affiliation = 'Enter your affiliation.';
	if (!answers.country.trim()) errors.country = 'Enter your country.';

	const instructorEmail = answers.instructorEmail.trim();
	if (asksForInstructor(answers) && instructorEmail && !isEmail(instructorEmail)) {
		errors.instructorEmail = 'Enter a valid email address, or leave it empty.';
	}
	return errors;
}

/** The registration to send. Instructor answers are dropped if the form no longer asks for them. */
export function toRegistration(answers: RegistrationAnswers): TeamRegistration {
	const instructor = asksForInstructor(answers);
	return {
		teamName: answers.teamName.trim(),
		email: answers.email.trim(),
		affiliation: answers.affiliation.trim(),
		country: answers.country.trim(),
		employment: answers.employment,
		participation: answers.participation,
		instructorName: instructor ? answers.instructorName.trim() : '',
		instructorEmail: instructor ? answers.instructorEmail.trim() : '',
		questions: answers.questions.trim(),
		members: answers.members
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean)
	};
}

/** The old form's check: something, an @, something, a dot, something. */
function isEmail(value: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Why a registration failed, for the form. The backend's message says what to change (e.g. a taken
 * team name), so it is kept.
 */
export function describeRegistrationFailure(reason: unknown): string {
	if (reason instanceof DataSourceError) {
		switch (reason.kind) {
			case 'forbidden':
				return `The task does not accept this team. ${reason.message}`;
			case 'invalid-data':
				return reason.message;
			case 'server':
				return `TIRA did not register the team. ${reason.message}`;
		}
	}
	return describeFailure(reason);
}
