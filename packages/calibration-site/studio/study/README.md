# Studio extraction study

This directory is the repository-only experiment map for the three public studio pages. It must never be copied into `dist/`. The GitHub repository is public, so these research files are public source material even though the website does not serve them. The previous calibration corpus remains archived separately.

## What the expectations mean

Every `expected` value in `cases.json` describes the current local View as AI pipeline: `process_html(prune_html(origin_html), url)`. These are synthetic parser baselines. They make no claim about current native ChatGPT extraction, Claude, Gemini, search retrieval, or stored search-index content.

The site uses ordinary studio copy. A candidate phrase appears once across the three origin documents, including attributes, metadata, scripts, and hidden content. Neutral DOM IDs identify elements without explaining their experimental purpose to visitors. Each case references a separate, plainly readable paragraph control on the same page. Opening, middle, and end controls help expose incomplete responses.

## Manifest

`cases.json` has `version: 1`, exactly the three `pages`, and a `cases` array:

| Field | Meaning |
| --- | --- |
| `id` | Stable private case name. |
| `page` | `/`, `/about/`, or `/contact/`. |
| `xpath` | Selector matching one candidate in the original document. |
| `phrase` | Unique natural text, attribute value, or image source URL. |
| `expected` | `keep` or `omit` in the current local parser. |
| `control` | ID of a plain paragraph control on the same page. Position controls reference themselves. |
| `channel` | Optional `text` default, or `image-url` for a reference lookup. |
| `notes` | Exact treatment, context, or interpretation limit. |

Image URL cases inspect the parser reference map. An image with no readable label supplies no searchable text phrase, so text absence alone cannot establish image handling. Cases that share an element, such as competing alt and title values, deliberately use separate unique phrases.

## Build and verify

From the repository root:

```sh
npm run build --workspace @serbyte/view-as-ai-calibration-site
uv run python packages/calibration-site/studio/check.py
uv run python packages/calibration-site/studio/check.py --capture packages/calibration-site/studio/study/baseline-alderformdesign
```

After GitHub triggers the deployment:

```sh
uv run python packages/calibration-site/studio/check.py --origin https://www.alderformdesign.com
```

The checker validates source phrase uniqueness, candidate selectors, external control references, parser presence, plain/complex button annotation, three-page indexability, canonical metadata, sitemap, robots permissions, internal links, fragments, assets, and exclusion of archived or private research from `dist/`. The deployed check requires the three HTML documents, robots file, and sitemap to match the local build exactly before running the same checks.

`--capture DIRECTORY` writes each verified origin document, parser text, parser URL map, and a receipt with source hashes and parser version. Failed checks produce no new capture. The baseline directory is tracked for later comparisons and remains excluded from deployment.

The original Vercel-domain capture remains in `baseline/`. The custom-domain baseline is in `baseline-alderformdesign/`. When replacing the domain, rebuild with the new canonical origin, update links outside this site, and capture a fresh baseline without overwriting earlier evidence.

## Later native and search experiments

1. Record the deployed commit, canonical origin, timestamp, tool/provider, and exact query or URL-open request.
2. Fetch and preserve the origin HTML at the same time. Preserve raw tool output through a programmatic path; model summaries are weaker evidence.
3. Run direct URL extraction and search retrieval as separate experiments. Start with page-specific visible controls, then use exact candidate phrases and a natural question referring to their subject. Scope search probes to the deployed domain and verify the returned source URL. Matches from GitHub or a source mirror do not establish retrieval from the website.
4. Record positive phrase presence and reference presence. Classify absence as **not observed** until crawl freshness, control retrieval, response completeness, and query behavior support a narrower conclusion.
5. Keep raw native/search captures alongside their query metadata in a new dated directory. Preserve the original synthetic baseline.

Search snippets and model responses expose selected retrieval results. They do not reveal the complete underlying index. A page can be indexed while a particular query fails to surface its text. Repeated shared navigation and footer copy can also interact with site-wide boilerplate detection.

## Isolation notes

- Class-only cases test the literal class signal. Inline visibility cases test a separate source attribute. The site's own CSS and browser behavior are additional observations to record explicitly.
- Main-content placement changes some current pruning rules. Keep each candidate's ancestor context stable when editing.
- Phrase uniqueness covers the three HTML documents. External backlinks, public source mirrors, or future pages can introduce alternate sources, so preserve provenance when interpreting search matches.
- A new parser version may change the synthetic baseline. Investigate a failing case before updating its expectation; never modify the public candidate merely to make the check pass.
