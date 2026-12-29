import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import type { RegistrationOptions, RegistrationResult } from '#lib/data/model.ts';
import type { RegistrationService } from '#lib/data/registration-service.ts';
import RegisterDialog from './RegisterDialog.svelte';

async function open(
	options: RegistrationOptions,
	registerTeam: RegistrationService['registerTeam'] = vi.fn(
		async (): Promise<RegistrationResult> => ({ teamId: 'team-rocket', teamIds: ['team-rocket'] })
	),
	taskName = 'Touché 2025'
) {
	const service: RegistrationService = {
		getRegistrationOptions: vi.fn(async () => options),
		registerTeam
	};
	const onclose = vi.fn();
	const onregistered = vi.fn();
	await render(RegisterDialog, {
		taskId: 'touche-2025',
		taskName,
		organizer: 'Webis',
		service: async () => service,
		onclose,
		onregistered
	});
	return { service, onclose, onregistered };
}

const dialog = () => page.getByRole('dialog', { name: 'Register for Touché 2025' });
const registerButton = () => page.getByRole('button', { name: 'Register team' });

async function fillRequired(teamName = 'Team Rocket') {
	await page.getByRole('textbox', { name: 'Team name' }).fill(teamName);
	await page.getByRole('textbox', { name: 'Email' }).fill('jessie@example.org');
	await page.getByRole('textbox', { name: 'Affiliation' }).fill('Rocket University');
	await page.getByRole('textbox', { name: 'Country' }).fill('Kanto');
}

describe('RegisterDialog.svelte', () => {
	it('fits a task with a long name into the dialog', async () => {
		await open(
			{ restricted: false, suggestedTeamNames: [] },
			undefined,
			'Power and Identification in Parliamentary Debates 2024'
		);
		const element = page.getByRole('dialog').element() as HTMLDialogElement;
		await expect.element(page.getByRole('textbox', { name: 'Team name' })).toBeVisible();

		for (const part of element.querySelectorAll<HTMLElement>(':scope > *')) {
			expect(part.scrollWidth, part.className).toBeLessThanOrEqual(element.clientWidth);
		}
		expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
	});

	it('registers the entered team once and closes', async () => {
		const { service, onregistered, onclose } = await open({
			restricted: false,
			suggestedTeamNames: []
		});
		await expect.element(dialog()).toBeVisible();

		await fillRequired();
		await page.getByRole('textbox', { name: 'Further team members' }).fill('James\nMeowth');
		await registerButton().click();

		await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
		expect(service.registerTeam).toHaveBeenCalledOnce();
		expect(service.registerTeam).toHaveBeenCalledWith(
			'touche-2025',
			expect.objectContaining({
				teamName: 'Team Rocket',
				email: 'jessie@example.org',
				members: ['James', 'Meowth']
			})
		);
		expect(onregistered).toHaveBeenCalledWith({ teamId: 'team-rocket', teamIds: ['team-rocket'] });
	});

	it('shows what is missing and sends nothing', async () => {
		const { service } = await open({ restricted: false, suggestedTeamNames: [] });

		await registerButton().click();

		await expect.element(page.getByText('Enter a team name.')).toBeVisible();
		await expect.element(page.getByText('Enter your email address.')).toBeVisible();
		expect(service.registerTeam).not.toHaveBeenCalled();
	});

	it('asks for the instructor of a course only', async () => {
		await open({ restricted: false, suggestedTeamNames: [] });
		await expect.element(page.getByRole('textbox', { name: 'Team name' })).toBeVisible();
		expect(page.getByRole('textbox', { name: 'Email of your instructor' }).query()).toBeNull();

		await page.getByRole('combobox', { name: 'I participate for' }).selectOptions('Course');

		await expect
			.element(page.getByRole('textbox', { name: 'Email of your instructor' }))
			.toBeVisible();
	});

	it('offers only the organizers’ names on a restricted task', async () => {
		const { service } = await open({ restricted: true, suggestedTeamNames: ['team-a', 'team-b'] });

		const name = page.getByRole('combobox', { name: 'Team name' });
		await expect.element(name).toBeVisible();
		await name.selectOptions('team-b');
		await page.getByRole('textbox', { name: 'Email' }).fill('jessie@example.org');
		await page.getByRole('textbox', { name: 'Affiliation' }).fill('Rocket University');
		await page.getByRole('textbox', { name: 'Country' }).fill('Kanto');
		await registerButton().click();

		await vi.waitFor(() => expect(service.registerTeam).toHaveBeenCalledOnce());
		expect(service.registerTeam).toHaveBeenCalledWith(
			'touche-2025',
			expect.objectContaining({ teamName: 'team-b' })
		);
	});

	it('says that registration is closed on a restricted task without free names', async () => {
		await open({ restricted: true, suggestedTeamNames: [] });

		await expect
			.element(page.getByText(/Registration for this task is not possible/))
			.toBeVisible();
		await expect.element(page.getByText(/\(Webis\)/)).toBeVisible();
		await expect.element(registerButton()).toBeDisabled();
	});

	it('shows the backend’s reason and keeps the answers to try again', async () => {
		const registerTeam = vi.fn(async (): Promise<RegistrationResult> => {
			throw new DataSourceError('server', "A team with name 'team-rocket' already exists");
		});
		const { onclose } = await open({ restricted: false, suggestedTeamNames: [] }, registerTeam);

		await fillRequired();
		await registerButton().click();

		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent(
				"TIRA did not register the team. A team with name 'team-rocket' already exists"
			);
		await expect
			.element(page.getByRole('textbox', { name: 'Team name' }))
			.toHaveValue('Team Rocket');
		expect(registerTeam).toHaveBeenCalledOnce();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('shows the invite link of the new team until the user is done', async () => {
		const registerTeam = vi.fn(async (): Promise<RegistrationResult> => ({
			teamId: 'team-rocket',
			teamIds: ['team-rocket'],
			inviteUrl: 'https://forum.example.org/invites/abc'
		}));
		const { onclose, onregistered } = await open(
			{ restricted: false, suggestedTeamNames: [] },
			registerTeam
		);

		await fillRequired();
		await registerButton().click();

		await expect.element(page.getByText('https://forum.example.org/invites/abc')).toBeVisible();
		expect(onregistered).toHaveBeenCalledOnce();
		expect(onclose).not.toHaveBeenCalled();
		await page.getByRole('button', { name: 'Done' }).click();
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('offers to load the form again if it failed', async () => {
		const service: RegistrationService = {
			getRegistrationOptions: vi
				.fn()
				.mockRejectedValueOnce(new DataSourceError('network', 'down'))
				.mockResolvedValueOnce({ restricted: false, suggestedTeamNames: [] }),
			registerTeam: vi.fn()
		};
		await render(RegisterDialog, {
			taskId: 't',
			taskName: 'Touché 2025',
			service: async () => service,
			onclose: vi.fn(),
			onregistered: vi.fn()
		});

		await page.getByRole('button', { name: 'Try again' }).click();

		await expect.element(page.getByRole('textbox', { name: 'Team name' })).toBeVisible();
	});
});
