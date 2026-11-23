import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SubmitWizard from './SubmitWizard.svelte';

const task = { id: 'archive-query-log', name: 'Archive Query Log' };

function open() {
	const onclose = vi.fn();
	const ondone = vi.fn();
	return { onclose, ondone, rendered: render(SubmitWizard, { task, onclose, ondone }) };
}

const next = () => page.getByRole('button', { name: 'Next' });

async function chooseDocker() {
	await page.getByRole('radio', { name: /^Docker image/ }).click();
	await next().click();
}

describe('SubmitWizard.svelte', () => {
	it('opens as a modal dialog on the type chooser, without a model type', async () => {
		await open().rendered;

		await expect.element(page.getByRole('dialog', { name: 'New submission' })).toBeVisible();
		await expect.element(page.getByRole('radio', { name: /^Docker image/ })).toBeVisible();
		await expect
			.element(page.getByRole('radio', { name: /^Model upload/ }))
			.not.toBeInTheDocument();
	});

	it('closes from the cancel button without reporting a result', async () => {
		const { onclose, ondone, rendered } = open();
		await rendered;

		await page.getByRole('button', { name: 'Cancel' }).click();

		expect(onclose).toHaveBeenCalledOnce();
		expect(ondone).not.toHaveBeenCalled();
	});

	it('stays on the chooser until the user continues with a chosen type', async () => {
		await open().rendered;

		await expect.element(next()).toBeDisabled();
		await page.getByRole('radio', { name: /^Docker image/ }).click();
		await expect
			.element(page.getByRole('heading', { name: 'What do you want to submit?' }))
			.toBeVisible();

		await next().click();
		await expect
			.element(page.getByRole('heading', { name: 'Prepare the TIRA client' }))
			.toBeVisible();
	});

	it('only continues once an option is chosen', async () => {
		await open().rendered;
		await page.getByRole('radio', { name: /Code submission/ }).click();
		await next().click();

		await expect.element(next()).toBeDisabled();
		await expect.element(page.getByText('Choose an option to continue.')).toBeVisible();

		await page.getByRole('radio', { name: /Via CI\/CD/ }).click();
		await expect.element(next()).toBeEnabled();
	});

	it('returns from the first step to the chooser with the type still chosen', async () => {
		await open().rendered;
		await chooseDocker();

		await page.getByRole('button', { name: 'Change type' }).click();

		await expect
			.element(page.getByRole('radio', { name: /^Docker image/ }))
			.toHaveAttribute('aria-checked', 'true');
	});

	it('ends every route with the optional model step, which can be skipped', async () => {
		const { onclose, ondone, rendered } = open();
		await rendered;
		await chooseDocker();
		await next().click();
		await next().click();
		await next().click();

		await expect
			.element(page.getByRole('heading', { name: 'Add a model (optional)' }))
			.toBeVisible();
		await expect.element(page.getByText('Step 4 of 4')).toBeInTheDocument();
		await page.getByRole('button', { name: 'Done' }).click();

		expect(ondone).toHaveBeenCalledWith({
			title: 'Image pushed',
			description: 'Reload the page to start your new software.'
		});
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('validates the Hugging Face model name when a model is added', async () => {
		await open().rendered;
		await chooseDocker();
		await next().click();
		await next().click();
		await next().click();

		await page.getByRole('switch', { name: /uses a model/ }).click();
		await page.getByRole('radio', { name: /From Hugging Face/ }).click();

		const field = page.getByRole('textbox', { name: 'Hugging Face model' });
		await field.fill('not-valid');
		await expect.element(page.getByText('Use the format organization/model-name.')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Done' })).toBeDisabled();

		await field.fill('google-bert/bert-base-uncased');
		await expect.element(page.getByRole('button', { name: 'Done' })).toBeEnabled();
	});

	it('hides the token until it is revealed', async () => {
		await open().rendered;
		await chooseDocker();

		await expect
			.element(page.getByText('tira-4f9c2a71e8d3b605', { exact: true }))
			.not.toBeInTheDocument();
		await page.getByRole('button', { name: 'Show token' }).click();
		await expect.element(page.getByText('tira-4f9c2a71e8d3b605', { exact: true })).toBeVisible();
	});
});
