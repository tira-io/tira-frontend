/**
 * Mock data for the dataset list, generated deterministically from the mock tasks.
 * Replace it with data from the TIRA API once the backend is connected.
 */
import { slugify, tasks } from './tasks.ts';

export type DatasetType = 'Public Training' | 'Private Test';

export type Dataset = {
	id: string;
	name: string;
	task: string;
	taskId: string;
	type: DatasetType;
	tiraId: string;
};

const VARIANTS = ['', '-spot-check', '-test', '-training'] as const;

function generate(): Dataset[] {
	return tasks.flatMap((task, taskIndex) =>
		VARIANTS.map((variant, variantIndex) => {
			const type: DatasetType = variant === '-test' ? 'Private Test' : 'Public Training';
			const name = `${slugify(task.name)}${variant}`;
			// Spread the dates over 2024-2026 without needing a real calendar.
			const day = String(1 + ((taskIndex * 7 + variantIndex * 5) % 28)).padStart(2, '0');
			const month = String(1 + ((taskIndex + variantIndex * 3) % 12)).padStart(2, '0');
			const year = 2024 + ((taskIndex + variantIndex) % 3);
			return {
				id: name,
				name,
				task: task.name,
				taskId: task.id,
				type,
				tiraId: `${name}-${year}${month}${day}-${type === 'Private Test' ? 'test' : 'training'}`
			};
		})
	);
}

export const datasets: Dataset[] = generate();
