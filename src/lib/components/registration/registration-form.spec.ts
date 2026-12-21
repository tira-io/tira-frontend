import { describe, expect, it } from 'vitest';
import { DataSourceError } from '#lib/data/errors.ts';
import {
	asksForInstructor,
	describeRegistrationFailure,
	emptyAnswers,
	registrationMode,
	toRegistration,
	validateAnswers,
	type RegistrationAnswers
} from './registration-form.ts';

const valid: RegistrationAnswers = {
	...emptyAnswers(),
	teamName: 'Team Rocket',
	email: 'ash@example.org',
	affiliation: 'Pallet Town University',
	country: 'Kanto'
};
const free = { kind: 'free', suggestions: [] } as const;

describe('registrationMode', () => {
	it('lets any name be entered on open tasks, with the names as suggestions', () => {
		expect(registrationMode({ restricted: false, suggestedTeamNames: ['a'] })).toEqual({
			kind: 'free',
			suggestions: ['a']
		});
	});

	it('offers only the listed names on restricted tasks, and is closed without any', () => {
		expect(registrationMode({ restricted: true, suggestedTeamNames: ['a', 'b'] })).toEqual({
			kind: 'pick',
			teamNames: ['a', 'b']
		});
		expect(registrationMode({ restricted: true, suggestedTeamNames: [] })).toEqual({
			kind: 'closed'
		});
	});
});

describe('validateAnswers', () => {
	it('accepts the required answers alone', () => {
		expect(validateAnswers(valid, free)).toEqual({});
	});

	it('requires team name, email, affiliation and country, like the old form', () => {
		expect(validateAnswers(emptyAnswers(), free)).toEqual({
			teamName: 'Enter a team name.',
			email: 'Enter your email address.',
			affiliation: 'Enter your affiliation.',
			country: 'Enter your country.'
		});
	});

	it('checks the length and the characters of the team name', () => {
		expect(validateAnswers({ ...valid, teamName: 'ab' }, free).teamName).toMatch(/at least 3/);
		expect(validateAnswers({ ...valid, teamName: 'x'.repeat(41) }, free).teamName).toMatch(
			/at most 40/
		);
		expect(validateAnswers({ ...valid, teamName: '---' }, free).teamName).toMatch(/letters/);
		expect(validateAnswers({ ...valid, teamName: 'Équipe 1' }, free)).toEqual({});
	});

	it('only accepts a listed name on a restricted task', () => {
		const pick = { kind: 'pick', teamNames: ['team-a'] } as const;
		expect(validateAnswers({ ...valid, teamName: 'team-b' }, pick).teamName).toMatch(/listed/);
		expect(validateAnswers({ ...valid, teamName: 'team-a' }, pick)).toEqual({});
	});

	it('checks email addresses, the instructor’s only while the form asks for it', () => {
		expect(validateAnswers({ ...valid, email: 'ash' }, free).email).toMatch(/valid/);
		const course = { ...valid, participation: 'Course', instructorEmail: 'oak' };
		expect(validateAnswers(course, free).instructorEmail).toMatch(/valid/);
		expect(validateAnswers({ ...course, participation: 'Industry Research' }, free)).toEqual({});
	});
});

describe('asksForInstructor', () => {
	it('asks students, courses and theses for their instructor', () => {
		expect(asksForInstructor({ employment: 'Undergraduate Student', participation: '' })).toBe(
			true
		);
		expect(asksForInstructor({ employment: '', participation: 'Thesis' })).toBe(true);
		expect(asksForInstructor({ employment: 'Industry', participation: 'Private Interest' })).toBe(
			false
		);
	});
});

describe('toRegistration', () => {
	it('trims the answers and turns the lines of members into a list', () => {
		expect(
			toRegistration({
				...valid,
				teamName: '  Team Rocket ',
				email: ' ash@example.org ',
				members: 'Misty, Cerulean, Kanto, misty@example.org\n\n  Brock  \r\n'
			})
		).toEqual({
			teamName: 'Team Rocket',
			email: 'ash@example.org',
			affiliation: 'Pallet Town University',
			country: 'Kanto',
			employment: '',
			participation: '',
			instructorName: '',
			instructorEmail: '',
			questions: '',
			members: ['Misty, Cerulean, Kanto, misty@example.org', 'Brock']
		});
	});

	it('drops instructor answers the form no longer asks for', () => {
		const answers = { ...valid, instructorName: 'Oak', instructorEmail: 'oak@example.org' };
		expect(toRegistration(answers)).toMatchObject({ instructorName: '', instructorEmail: '' });
		expect(toRegistration({ ...answers, participation: 'Course' })).toMatchObject({
			instructorName: 'Oak',
			instructorEmail: 'oak@example.org'
		});
	});
});

describe('describeRegistrationFailure', () => {
	it('keeps the backend’s message, which says what to change', () => {
		expect(
			describeRegistrationFailure(
				new DataSourceError('server', "A team with name 'x' already exists")
			)
		).toBe("TIRA did not register the team. A team with name 'x' already exists");
		expect(
			describeRegistrationFailure(new DataSourceError('forbidden', 'team name is not allowed'))
		).toBe('The task does not accept this team. team name is not allowed');
	});

	it('explains an ended session like the other forms', () => {
		expect(describeRegistrationFailure(new DataSourceError('unauthorized', 'x'))).toMatch(
			/session has ended/
		);
	});
});
