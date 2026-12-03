/**
 * Values the dataset form offers while typing. Organizers can still add others, e.g. a format
 * newer than this list.
 */
import type { TrustedEvaluator } from '#lib/data/model.ts';
import type { ListSuggestion } from '../form/list-items.ts';

/**
 * The formats TIRA checks submissions against: the keys of `FORMAT_TO_CHECK` in
 * `python-client/tira/check_format.py` of tira-io/tira. The common ones come first.
 */
export const DATASET_FORMATS: readonly ListSuggestion[] = [
	{ value: 'run.txt', detail: 'TREC run file' },
	{ value: '*.jsonl', detail: 'Any JSON Lines file' },
	{ value: '*.tsv', detail: 'Any TSV file' },
	{ value: 'qrels.txt', detail: 'Relevance judgments' },
	{ value: 'ir_metadata', detail: 'ir_metadata YAML' },
	{ value: 'run-with-metadata', detail: 'Run file with ir_metadata' },
	{ value: 'arbitrary', detail: 'Not checked' },
	{ value: 'trec-eval-leaderboard', detail: 'Per-query trec_eval scores' },
	{ value: 'trec-rag-runs', detail: 'TREC RAG responses' },
	{ value: 'query-processor', detail: 'Processed queries' },
	{ value: 'document-processor', detail: 'Processed documents' },
	{ value: 'ir-dataset-corpus', detail: 'Queries and corpus' },
	{ value: 'lsr-benchmark-inputs', detail: 'Learned sparse retrieval inputs' },
	{ value: 'terrier-index', detail: 'Terrier index' },
	{ value: 'lightning-ir-document-embeddings', detail: 'Document embeddings' },
	{ value: 'lightning-ir-query-embeddings', detail: 'Query embeddings' },
	{ value: 'GenIR-Simulation', detail: 'Simulated user turns' },
	{ value: 'touche-image-retrieval', detail: 'Touché image retrieval run' },
	{ value: 'LongEvalLags', detail: 'LongEval runs per lag' },
	{ value: 'LongEvalRAG', detail: 'LongEval RAG runs' },
	{ value: 'LongEvalUsimLags', detail: 'LongEval user simulation' },
	{ value: 'sisap-predictions', detail: 'SISAP results (HDF5)' },
	{ value: 'text-alignment-corpus', detail: 'Text alignment pairs' },
	{ value: 'text-alignment-features', detail: 'Text alignment annotations' },
	{ value: 'style-change-detection-corpus', detail: 'Style change problems' },
	{ value: 'style-change-detection-predictions', detail: 'Style change predictions' },
	{ value: 'multi-author-writing-style-analysis-problems', detail: 'Writing style problems' },
	{ value: 'multi-author-writing-style-analysis-solutions', detail: 'Writing style solutions' },
	{ value: 'multi-author-writing-style-analysis-truths', detail: 'Writing style truth' },
	{ value: 'power-and-identification-predictions', detail: 'Power and ideology predictions' },
	{ value: 'power-and-identification-truths', detail: 'Power and ideology labels' },
	{ value: 'pan-text-watermarking', detail: 'Watermarked texts' },
	{ value: 'aggregated-results.json', detail: 'Aggregated results' }
];

/** Formats of ground truth, offered first for the truth. */
const USUAL_TRUTH_FORMATS = new Set([
	'qrels.txt',
	'*.jsonl',
	'*.tsv',
	'multi-author-writing-style-analysis-truths',
	'power-and-identification-truths'
]);

/** The same formats, the usual ones for ground truth first. */
export const TRUTH_FORMATS: readonly ListSuggestion[] = [
	...DATASET_FORMATS.filter(({ value }) => USUAL_TRUTH_FORMATS.has(value)),
	...DATASET_FORMATS.filter(({ value }) => !USUAL_TRUTH_FORMATS.has(value))
];

/** Common measures of each trusted evaluator, in the evaluator's own spelling. */
export const MEASURES: Record<TrustedEvaluator, readonly ListSuggestion[]> = {
	retrieval: [
		{ value: 'nDCG@10', detail: 'Normalized DCG at 10' },
		{ value: 'nDCG@20', detail: 'Normalized DCG at 20' },
		{ value: 'nDCG@100', detail: 'Normalized DCG at 100' },
		{ value: 'RR', detail: 'Reciprocal rank' },
		{ value: 'RR@10', detail: 'Reciprocal rank at 10' },
		{ value: 'P@10', detail: 'Precision at 10' },
		{ value: 'P@20', detail: 'Precision at 20' },
		{ value: 'AP', detail: 'Average precision' },
		{ value: 'R@100', detail: 'Recall at 100' },
		{ value: 'R@1000', detail: 'Recall at 1000' },
		{ value: 'Bpref', detail: 'Binary preference' },
		{ value: 'Judged@10', detail: 'Judged share of the top 10' }
	],
	classification: [
		{ value: 'accuracy' },
		{ value: 'f1', detail: 'F1 score' },
		{ value: 'precision' },
		{ value: 'recall' }
	],
	generation: [{ value: 'bleu' }, { value: 'rouge' }, { value: 'bertscore' }]
};
