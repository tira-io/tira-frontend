import type {
	DatasetPart,
	DatasetVisibility,
	EventRelation,
	PublicationPlatform,
	SystemKind
} from './model.ts';

/** How the UI names the model's enum values. */
export const DATASET_VISIBILITY_LABELS: Record<DatasetVisibility, string> = {
	public: 'Public Training',
	confidential: 'Private Test',
	hidden: 'Hidden'
};

export const SYSTEM_KIND_LABELS: Record<SystemKind, string> = {
	docker: 'Docker',
	vm: 'VM',
	upload: 'Upload'
};

export const DATASET_PART_LABELS: Record<DatasetPart, string> = {
	inputs: 'inputs',
	truths: 'truths'
};

export const EVENT_RELATION_LABELS: Record<EventRelation, string> = {
	overview: 'Overview',
	participant: 'Participant',
	citing: 'Citing'
};

export const PUBLICATION_PLATFORM_LABELS: Record<PublicationPlatform, string> = {
	pdf: 'PDF',
	'ir-anthology': 'IR Anthology',
	dblp: 'DBLP',
	doi: 'DOI',
	openalex: 'OpenAlex'
};

/** The mount points of a dataset's files, as systems see them. */
export const FILE_ROOT_LABELS: Record<string, string> = {
	$inputDir: 'Input directory',
	$inputDataset: 'Input dataset'
};

/** The documentation page of an `ir_datasets` ID, e.g. `https://ir-datasets.com/argsme.html#argsme/2020-04-01/touche-2020-task-1`. */
export function irDatasetsUrl(id: string): string {
	return `https://ir-datasets.com/${encodeURIComponent(id.split('/')[0])}.html#${encodeURI(id)}`;
}
