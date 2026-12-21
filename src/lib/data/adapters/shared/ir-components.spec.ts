import { describe, expect, it, vi } from 'vitest';
import { toLegacyIrComponents, toV1IrComponents } from './ir-components.ts';

/** `context.tirex_components` as `data_api.tirex_components` builds it from the YAML catalog. */
const LEGACY_CATALOG = [
	{
		identifier: 'dataset',
		display_name: 'Dataset',
		links: [
			{ display_name: 'Tutorial', href: 'https://github.com/tira-io/tutorial', target: '_blank' }
		],
		components: [
			{
				identifier: 'antique',
				display_name: 'Antique',
				component_type: ['TIREx'],
				ir_datasets_id: 'antique',
				links: [{ display_name: 'ir_datasets', href: 'https://ir-datasets.com/antique.html' }]
			}
		]
	},
	{
		identifier: 'retrieval',
		display_name: 'Retrieval',
		components: [
			{
				identifier: 'lexical',
				display_name: 'Lexical',
				components: [
					{
						identifier: 'bm25',
						display_name: 'BM25',
						component_type: ['TIREx', 'Tutorial'],
						focus_type: ['Recall'],
						tirex_submission_id: 'ir-benchmarks/tira-ir-starter/BM25',
						links: [
							{ display_name: 'Submission in TIREx', href: '/submissions/ir-benchmarks/BM25' },
							{ display_name: 'Unsafe', href: 'javascript:alert(1)' }
						]
					}
				]
			}
		]
	}
];

describe('TIREx components', () => {
	it('maps the legacy catalog to a tree with path IDs and the section as type', () => {
		const [dataset, retrieval] = toLegacyIrComponents(LEGACY_CATALOG, 'catalog');

		expect(dataset).toEqual({
			id: 'dataset',
			name: 'Dataset',
			type: 'dataset',
			tags: [],
			focus: [],
			description: undefined,
			tirexSubmissionId: undefined,
			irDatasetsId: undefined,
			links: [{ label: 'Tutorial', url: 'https://github.com/tira-io/tutorial' }],
			children: [
				expect.objectContaining({
					id: 'dataset/antique',
					type: 'dataset',
					tags: ['TIREx'],
					irDatasetsId: 'antique'
				})
			]
		});
		expect(retrieval.children[0].children[0]).toMatchObject({
			id: 'retrieval/lexical/bm25',
			name: 'BM25',
			type: 'retrieval',
			tags: ['TIREx', 'Tutorial'],
			focus: ['Recall'],
			tirexSubmissionId: 'ir-benchmarks/tira-ir-starter/BM25',
			// The old frontend's own path and unsafe URLs are dropped.
			links: []
		});
	});

	it('skips a component without identifier and keeps its siblings', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const components = toLegacyIrComponents(
			[{ display_name: 'No ID' }, { identifier: 'ok', display_name: 'OK' }],
			'catalog'
		);
		expect(components.map(({ id }) => id)).toEqual(['ok']);
		expect(warn).toHaveBeenCalledOnce();
		warn.mockRestore();
	});

	it('uses the identifier as name if the display name is missing', () => {
		expect(toLegacyIrComponents([{ identifier: 'x' }], 'catalog')[0].name).toBe('x');
	});

	it('rejects a catalog that is not a list', () => {
		expect(() => toLegacyIrComponents({}, 'catalog')).toThrow(/catalog: expected an array/);
	});

	it('reads the proposed v1 format', () => {
		const components = toV1IrComponents(
			{
				components: [
					{
						id: 'retrieval',
						name: 'Retrieval',
						type: 'retrieval',
						tags: [],
						links: [{ label: 'Paper', url: 'https://example.org/paper' }],
						children: [
							{
								id: 'retrieval/bm25',
								name: 'BM25',
								type: 'retrieval',
								tags: ['TIREx'],
								focus: ['Precision'],
								tirexSubmissionId: 'x/y/BM25'
							}
						]
					}
				]
			},
			'GET /v1/tirex/components'
		);
		expect(components[0].links).toEqual([{ label: 'Paper', url: 'https://example.org/paper' }]);
		expect(components[0].children[0]).toMatchObject({
			id: 'retrieval/bm25',
			tags: ['TIREx'],
			focus: ['Precision'],
			tirexSubmissionId: 'x/y/BM25',
			children: []
		});
	});
});
