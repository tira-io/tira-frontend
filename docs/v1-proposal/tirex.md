# Proposal: v1 TIREx catalog

The target specification has `GET /v1/tirex/components` (V27) and
`GET /v1/tirex/components/{componentId}/snippet` (V28), but V27 has no response schema and V28
types `componentId` as a ULID, although components are identified by their TIREx submission
(`ir-benchmarks/<team>/<software>`). Both are not implemented; the legacy E68 and E67 are still
in use. `v1-data-source.ts` (`listIrComponents`, `getIrComponentSnippet`) calls them as proposed
here.

| #   | Endpoint                                               | Replaces | Request | Success                                            |
| --- | ------------------------------------------------------ | -------- | ------- | -------------------------------------------------- |
| T1  | `GET /v1/tirex/components` (V27, schema added)         | E68      | –       | 200 `{ components: IrComponent[] }`; 204 if empty  |
| T2  | `GET /v1/tirex/components/{componentId}/snippet` (V28) | E67      | –       | 200 `text/plain`; 404 problem+json for unknown IDs |

`IrComponent` is the domain model as JSON:
`{ id, name, type, tags: string[], focus: string[], description?, tirexSubmissionId?, irDatasetsId?, links: { label, url }[], children: IrComponent[] }`.

- `id` is the path of identifiers (`retrieval/lexical/bm25`), because identifiers in the YAML
  catalog are only unique among siblings.
- `type` is the top-level section (`dataset`, `document_processing`, `query_processing`,
  `retrieval`, `reranking`, `evaluation`) for every component of the section, so a client does
  not need to walk up the tree.
- `links` contains absolute http(s) URLs only. The legacy catalog adds `/submissions/{id}`, a
  route of the old frontend; v1 drops it, because `tirexSubmissionId` says the same.
- T2's `componentId` is the `tirexSubmissionId` (URL-encoded, it contains `/`), not a ULID.

## Why not copy the legacy behaviour

- E67 and its duplicate `/api/snippets-for-tirex-components` (M8) answer an unknown component
  with HTTP 200 and `status: 1`, and an unknown component type with HTTP 200 and an empty snippet,
  because the error response is built without `return`. T2 answers 404.
- The retrieval snippet of E67 references an undefined `dataset_id`; T2 must produce code that
  runs (`dataset=dataset`).
- E68 is computed from a YAML file at import time; T1 can be cached with `ETag` /
  `Cache-Control: public, max-age=3600`, since it only changes with a deployment.

## Open points for the backend

- Should T2 also accept the path `id` for components without a TIREx submission (datasets with
  an `ir_datasets_id` get an indexing snippet today)?
