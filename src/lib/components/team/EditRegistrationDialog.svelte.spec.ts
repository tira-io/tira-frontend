import { page } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TeamDetails } from '#lib/data/model.ts';
import EditRegistrationDialog from './EditRegistrationDialog.svelte';

const details: TeamDetails = {
	id: 'team-a',
	name: 'Team A',
	email: 'a@a.example',
	affiliation: 'Uni',
	country: 'DE',
	employment: '',
	participation: '',
	instructorName: '',
	instructorEmail: '',
	questions: '',
	members: ''
};

it('keeps the internal team name and saves the changed team name', async () => {
	const onsave = vi.fn<(saved: Omit<TeamDetails, 'id'>) => Promise<void>>(async () => {});
	await render(EditRegistrationDialog, { details, onclose: () => {}, onsave });

	await expect.element(page.getByLabelText('Internal team name')).toHaveAttribute('readonly');
	await page.getByLabelText('Team Name').fill('Team Alpha');
	await page.getByRole('button', { name: 'Save' }).click();

	expect(onsave).toHaveBeenCalledWith(
		expect.objectContaining({ name: 'Team Alpha', country: 'DE' })
	);
	expect(onsave.mock.calls[0][0]).not.toHaveProperty('id');
});

it('does not save a team name that is too short', async () => {
	const onsave = vi.fn<(saved: Omit<TeamDetails, 'id'>) => Promise<void>>(async () => {});
	await render(EditRegistrationDialog, { details, onclose: () => {}, onsave });

	await page.getByLabelText('Team Name').fill('ab');
	await page.getByRole('button', { name: 'Save' }).click();

	await expect.element(page.getByText(/at least 3 characters/)).toBeVisible();
	expect(onsave).not.toHaveBeenCalled();
});
