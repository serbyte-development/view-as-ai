---
summary: "ChatGPT web.run formatter lineage, native evidence, regression workflow, and boundaries that govern parity changes."
paths:
  - src/view_as_ai/
  - packages/npm/src/
  - tests/
  - pyproject.toml
  - packages/calibration-site/CALIBRATION_RESULTS.md
  - packages/calibration-site/captures/
  - packages/calibration-site/scripts/calibration-score.py
---

# Parser Calibration

## Source and boundaries

`src/view_as_ai/parser.py` adapts the small formatter from OpenAI's public
`gpt-oss` revision `750cfe908fdc9dd1f0e9bfcd92a4bb1adb0aa81c`.
`THIRD_PARTY_NOTICES.md` records attribution and dependency licenses.
`src/view_as_ai/cli.py` owns file, stdin, HTTP, output, and failure handling.
The parser owns pure HTML-to-text conversion. Fetching stays outside it.

## Evidence and maintenance

The original calibration used native ChatGPT `web.run` captures across a broad
set of real pages. The current controlled calibration corpus under
`packages/calibration-site/captures/` is retained as fixed evidence alongside
compact golden fixtures and synthetic regressions.

New controlled native experiments require a reachable public deployment. The original fixture
site is archived in `packages/calibration-site/`; its default production build now serves
the Alder & Form indexing study. Restore the archived fixtures deliberately when needed, as
described in [Calibration Site](calibration-site.md). Local synthetic HTML remains useful for
regressions, but localhost-only behavior is not evidence of native `web.run` extraction.

Do not restart broad calibration for routine maintenance. Replay the fixed
controlled corpus first with:

```bash
npm run calibration:score --workspace @serbyte/view-as-ai-calibration-site
```

The scorer compares native/current sentinel occurrence counts using the curated
evidence path for each ledger row. Verified regressions fail the command; known
mismatches and improvements are reported separately. Truncation is currently
deferred, and follow-up/blocked/deferred/inconclusive rows are not scored.

If native behavior changes enough to matter, reproduce the mismatch against
current native output and add the smallest generic fix.

For changes to the native Node package, also run
`npm run check:parity --workspace view-as-ai`. This replays the same saved corpus against both
implementations and checks the six golden fixtures. See [Native Node.js runtime](node-runtime.md).

The XHTML fixture contains `href="#"`. Python versions before 3.14 drop that final `#`
during URL resolution. The Python parser preserves explicit empty fragments so the URL
comparison stays strict across supported versions and matches Node.

## Findings that affect implementation

- Inputs expose placeholders; values and checked state stay absent. Hidden input markers can remain.
- Selects become `[Select]`; options disappear. OpenAI docs' adjacent `Docs Overview` is separate DOM text.
- Text-only buttons emit `[Button: label]`. Buttons that contain child markup flatten to their readable
  child content. Preserve original button structure through control classification even when an omitted
  child such as inline SVG will be removed afterward.
- A `role` or ARIA label alone does not provide a replacement button label.
- Fragment links stay references. Reference IDs are local to a particular extracted document.
- Reference whitespace is asymmetric in observed native output: an HTTP(S) reference does not get
  an invented leading separator, but it does get a trailing separator. Thus source like
  `text<a>link</a>` can serialize as `text【ref】`, while adjacent references remain separated.
- Image descriptions refer to image URLs. Tables need cell boundaries; mixed row-header tables have no invented header divider.
- Preserve preformatted indentation and surrounding text when removing a node. Global converter mutation is unnecessary.
- Script, style, template, MathML, and inline SVG subtrees are omitted from model-visible text. SVG
  omission applies to SVG text, descriptions, links, and fallback text inside the subtree.
- Template contents include declarative shadow-DOM templates.
- U+200B zero-width spaces survive native extraction and should be preserved.
- `slick-cloned` and `swiper-slide-duplicate` class tokens alone do not justify pruning.
- Controlled fixtures preserve utility-navigation, secondary-navigation, contextual-sidebar/footer,
  language-switcher, and color-theme blocks. Related-navigation, controlled promo-banner,
  cookie-notice, social-links, and share-buttons fixtures are omitted.
- The responsive `hidden-md` token is omitted in controlled captures even without a CSS rule.
- Breadcrumb behavior is signal-specific and has drifted. Current native testing preserves
  `aria-label="Breadcrumb"`, including a one-link fixture and the Serbyte article breadcrumb.
  `class="breadcrumb"` remains a confirmed pruning signal. Class/id breadcrumb variants in the
  parser come from older controlled evidence and should be revalidated before broadening the rule.
  Visible schema.org `BreadcrumbList` microdata is retained.
- Remote fetch behavior parses `text/html`, exposes `text/plain` or missing `Content-Type`
  literally, and rejects `application/xhtml+xml`.

## Known residuals

Native results can prune navigation differently and use different blank lines,
Markdown structure, or reference numbering. Those formatting differences are
not primary. Avoid selectors specific to individual sites. Client-rendered-only
content, shadow DOM, and fetched iframe documents are outside the stable runtime.
Large-response truncation remains a native-tool boundary. The broad link/image/iframe omissions
seen on the kitchen-sink page require isolated follow-up before changing formatter behavior.
Native extraction can change over time: September 2026 evidence omitted
`aria-label="Breadcrumb"`, while November 2026 retesting preserves the same semantic pattern.
Treat old captures as evidence for their date, not immutable provider behavior.
SEM-034 remains a scored historical mismatch against its September capture. The current
retention behavior is protected by the parser and pruner regression tests.

Cross-provider behavior differs substantially. Read
[Provider Extraction Behavior](provider-extraction-behavior.md) before applying ChatGPT pruning
rules to Claude, Gemini, or another browsing system.

Usage and checks live in `README.md`; concise durable state lives in this wiki.
