---
summary: "Alder & Form indexing study, archived controlled fixtures, and native extraction calibration workflow."
paths:
  - packages/calibration-site/src/
  - packages/calibration-site/studio/
  - packages/calibration-site/archive/
  - packages/calibration-site/scripts/build.mjs
  - packages/calibration-site/package.json
  - packages/calibration-site/tsconfig.json
  - packages/calibration-site/biome.json
---

# Calibration Site

## Purpose

Since November 29, 2026, the default deployment serves the three-page fictional Alder & Form
design studio. Its configured canonical origin is `https://www.alderformdesign.com`. The public
pages `/`, `/about/`, and `/contact/` contain natural probe phrases for separate direct extraction
and indexed search retrieval experiments. See `packages/calibration-site/studio/README.md` and
`studio/study/README.md` for the study design and frozen local baselines.

The original controlled fixture site at `https://view-as-ai.vercel.app/` is archived. Its source,
capture bundles, plans, and results remain in the repository. Old fixture URLs are no longer
served by the default build. Use `npm run build:archive --workspace @serbyte/view-as-ai-calibration-site`
to rebuild the static fixtures locally and `archive/README.md` for restoring a public fixture
deployment. Native browsing experiments require reachable public URLs.

Archived focused diagnostic routes:

- `/experiments/breadcrumb-context/` isolates breadcrumb child structure and semantic signals.
- `/experiments/claude-pruning/` exposes uniquely named markers for known ChatGPT pruning signals
  plus keep controls, making cross-provider extraction differences easy to inspect.

The Claude pruning page keeps each case title outside the candidate subtree and the
`CLAUDE_*` marker inside it. Missing marker means the provider removed or transformed the tested
subtree while the surrounding case label can still identify the treatment.

## Architecture

Both site builds live in `packages/calibration-site/` and use static origin HTML:

- React and TypeScript/TSX are used for maintainable fixture authoring.
- `react-dom/server` and `renderToStaticMarkup()` generate origin HTML.
- The default `scripts/build.mjs` compiles and runs `studio/build.tsx`; the archived build uses `scripts/build-calibration.mjs`. Both write static files to `dist/`.
- There is no hydration. The studio includes a small script for local user interactions; archived fixtures use client JavaScript only when explicitly testing it.
- CSS used to test visibility or layout behavior should be explicit and minimal.
- Vercel serves the generated `dist/` directory as the public site.

Avoid adding framework behavior that would become an uncontrolled variable in baseline tests.

## Calibration Model

The following model describes the archived controlled fixture campaign. The current studio
study uses natural unique phrases and visible controls across three related pages.

The main fixture can test many DOM-level behaviors on one page, but a single page cannot answer
every extraction question. Site-level behavior may depend on repeated navigation, shared
boilerplate, sibling pages, internal links, or other cross-page signals.

Fixtures therefore use both:

- dense single-page matrix cases with unique sentinel text for each behavior;
- multiple related pages designed to test recurrence, shared templates, navigation, and other
  site-level signals.

For independent page-local hypotheses, prefer a dense matrix over many one-case routes. Current
follow-up matrices target roughly 5,000 to 10,000 words with treatments distributed through the
page and position sentinels that reveal truncation. Multi-deployment testing is reserved for
questions that genuinely depend on site-wide recurrence or deployment state.

When a native behavior is established from this public site, preserve the smallest useful evidence
in the active regression suite and summarize durable findings in the wiki.

Manual Claude and Gemini captures from the pruning diagnostic are currently summarized in
[Provider Extraction Behavior](provider-extraction-behavior.md). They are useful provider evidence
but are not part of the ChatGPT calibration scorer. Re-run them before implementing a dedicated
provider mode because provider extraction can drift independently.

For text-faithful native ChatGPT captures, follow
`packages/calibration-site/capture/code-mode-prompt.md`. That procedure keeps the live OpenAI-side
result on a programmatic path from the web tool response to the repository instead of manually
transcribing or paraphrasing it through the model. A terminal newline or line-ending normalization
is acceptable; substantive text changes are not.

The end-to-end agent workflow is
`packages/calibration-site/capture/README.md`: capture native output, finalize the evidence bundle,
compare the saved origin with the current parser, then record the finding in the results ledger.
Finalized captures preserve both the origin body and response headers so fetch-metadata experiments
have fixed paired evidence.

## Request telemetry

The public calibration deployment uses Vercel Routing Middleware to log a structured request
fingerprint before routing/cache handling. Each log line begins with `VAI_REQUEST_TELEMETRY` and
contains the request method, path/query, host, sorted incoming headers, deployment/runtime metadata,
timestamp, and a generated telemetry ID. Authorization, cookie, secret, token, and bypass-header
values are redacted while their presence remains visible.

Use Vercel runtime logs to inspect a native capture's request without modifying fixture HTML:

```bash
vercel logs --project view-as-ai --scope serbyte-development \
  --environment production --since 30m --query 'VAI_REQUEST_TELEMETRY' --expand
```

### Native `web.run` telemetry workflow

Use a unique query marker when opening a fixture so the request can be found unambiguously in the
runtime logs. The query value itself is calibration-neutral unless the test is specifically about
URLs or query strings.

For example, after restoring the archived fixture deployment, open a unique marked URL through
native ChatGPT `web.run` (adjust the host to the actual deployment):

```text
https://view-as-ai.vercel.app/baseline/?telemetry_probe=native-2026-09-28-01
```

Then retrieve only the matching request:

```bash
vercel logs \
  --project view-as-ai \
  --scope serbyte-development \
  --environment production \
  --since 30m \
  --query 'native-2026-09-28-01' \
  --expand
```

To inspect all recent telemetry instead:

```bash
vercel logs \
  --project view-as-ai \
  --scope serbyte-development \
  --environment production \
  --since 30m \
  --query 'VAI_REQUEST_TELEMETRY' \
  --expand
```

For a live capture, start log streaming before opening the URL:

```bash
vercel logs \
  --project view-as-ai \
  --scope serbyte-development \
  --environment production \
  --follow \
  --json
```

Look for a `VAI_REQUEST_TELEMETRY` message whose `pathname` and `search` match the requested fixture.
The JSON payload records the caller's HTTP headers plus Vercel-provided request metadata. Useful
fields include `user-agent`, `accept*`, `x-request-id`, Vercel region/geolocation fields, and
`x-vercel-ja4-digest`. Treat Vercel geolocation as the network egress location seen by Vercel, not
as evidence of a physical client device or user location.

If multiple requests hit the same URL, use the unique query marker first, then preserve the
telemetry ID, Vercel request ID, timestamp, deployment Git SHA, and relevant header values with the
capture notes. Credential-like header values are redacted by middleware before logging.

Do not render request telemetry into calibration pages. That would alter the origin being measured
and could change native extraction behavior.

The complete test inventory and experiment design live in
`packages/calibration-site/CALIBRATION_PLAN.md`. In particular, site-wide recurrence must be tested
with controlled multi-page and sequential-deployment experiments rather than inferred from one
kitchen-sink page.

The concrete implementation checklist is `packages/calibration-site/BUILD_PLAN.md`. It maps every
calibration ID to the route/resource/scenario that must be built and is coverage-checked by the
package tooling.

Execution status and findings live in `packages/calibration-site/CALIBRATION_RESULTS.md`. The
package check verifies that every planned test ID has exactly one results row.
