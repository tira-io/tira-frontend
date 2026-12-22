# Proposal: v1 search

One endpoint for the search field of the header (suggestions while typing) and the page `/search`.
Neither the legacy API nor the v1 target specification has a search. The OpenAPI file is
[`search.openapi.yml`](search.openapi.yml); `v1-search-service.ts` calls the endpoint as proposed.

| #   | Endpoint                                              | Replaces                                            | Request | Success                                |
| --- | ----------------------------------------------------- | --------------------------------------------------- | ------- | -------------------------------------- |
| Q1  | `GET /v1/search?q=…&types=task,system&limit=&offset=` | loading `/api/task-list`, E72 and all datasets (\*) | –       | 200 `{ query, results: { tasks, … } }` |

(\*) Until the backend has Q1, the frontend loads the three lists once and searches them in the
browser (`list-search.ts`). That is about 120 kB compressed, and the datasets alone take about five
seconds on the live server. With Q1, a search is one small request.

## Request

| Parameter | Default | Meaning                                                                             |
| --------- | ------- | ----------------------------------------------------------------------------------- |
| `q`       | –       | Required, up to 200 characters. 400 without a letter or digit.                      |
| `types`   | all     | Comma-separated: `task`, `system`, `dataset`. Only these are searched and returned. |
| `limit`   | 10      | Results **per type**, 1 to 50. The header asks for 4, the search page for 25.       |
| `offset`  | 0       | Results to skip per type; "Show more" sends `types=system&offset=25`. At most 1000. |

## Response

```json
{
	"query": "touche image",
	"results": {
		"tasks": {
			"total": 1,
			"items": [
				{
					"id": "touche-2024",
					"name": "Image Retrieval for Arguments",
					"organizer": { "id": "touche", "name": "Touché" },
					"year": "2024",
					"excerpt": "…find an image that supports the claim…"
				}
			]
		},
		"systems": { "total": 0, "items": [] },
		"datasets": { "total": 0, "items": [] }
	}
}
```

- **Grouped by type, each with its `total`.** The clients show groups and tabs with counts; scores of
  different types cannot be compared, so one mixed list would need an arbitrary order.
- **Light items:** only what a result shows, with the names of the other v1 schemas, not whole tasks
  and datasets.
- **`excerpt` is plain text** (at most 200 characters around the match), only present if the
  description matches. No HTML and no `<mark>`: the client marks the words itself, so descriptions
  that organizers write cannot inject markup.
- **No results is a 200** with `total: 0`, not a 204 or 404: the frontend takes a 404 as "this
  backend has no search" and falls back to the lists.

## Matching and ranking

What the frontend's own search does, so that results do not change when Q1 arrives:

1. Fold `q` and the fields: no case, no diacritics (`touche` finds "Touché"), punctuation separates
   words (`image-search` is "image search").
2. **Every** word must occur, in any field and any order.
3. The score is the sum over the words of the best _weight × closeness_: whole word 4, beginning of a
   word 3, inside of a word 1.
4. Extra points if the query is the name (1000), or occurs in it as a phrase (at the start 100,
   elsewhere 20).
5. Ties: tasks by year, the latest first; then in the order of the lists, so that paging is stable.

| Type    | Fields and weights                                                  |
| ------- | ------------------------------------------------------------------- |
| task    | name 10, id 8, year 6, organizer 5, description 1                   |
| system  | name 10, team 8, task IDs 2                                         |
| dataset | name 10, id 8, `irDatasetsIds` 6, name of the task 4, description 1 |

The clever part the browser cannot do well: if nothing matches, compare with trigrams and return the
best correction as `corrected` ("clubweb" → "clueweb"). The client then offers it ("Did you mean …?")
instead of the server silently searching for something else. The frontend does not use it yet.

## Implementation notes

- **Permissions:** search exactly what the caller may list. Hidden or deprecated items must not
  show, **not even in `total`** or `corrected`, which would reveal their existence. Never search
  anonymous uploads, tokens or the e-mail addresses of registrations.
- **Database:** `TIRA_DB_ENGINE` is SQLite by default, so nothing here needs Postgres. The live data
  (about 100 tasks, 2,400 systems, 800 datasets) is small enough to keep the folded fields in the
  Django cache and rank them in Python, renewed when an item is saved. If it grows: SQLite FTS5
  (`remove_diacritics 2`, prefix index) or Postgres `tsvector` with `unaccent` and `pg_trgm`.
- **Caching:** `ETag`, and `Cache-Control: private, max-age=60` since the result depends on the caller.
  Typing and deleting a letter then costs no request.
- **Load:** the header waits 150 ms after the last key and ignores outdated answers. Limit anonymous
  callers (e.g. 60 per minute and IP address), and answer 429 with `Retry-After`.
- **Privacy:** queries can contain names. Do not store them with the user's account.
- `offset` instead of a cursor: ranked results have no key to continue after, and nobody pages deep.

## Alternatives

- `GET /v1/tasks?q=`, `/v1/systems?q=` and `/v1/datasets?q=`: three requests per pause in typing and
  three rankings to keep alike. Useful later as filters of the lists, but not for this.
- A separate `/v1/search/suggest`: the same query with a smaller `limit`.

## Open points for the backend

- Should teams, runs or publications be found as well? They would be more values of `types`; clients
  must therefore ignore keys in `results` that they do not know.
- Is a system without a public run listed for its own team? Q1 should follow E72.
