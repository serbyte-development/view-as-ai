# View as AI

Preview how ChatGPT reads a webpage.

[![PyPI version](https://img.shields.io/pypi/v/view-as-ai)](https://pypi.org/project/view-as-ai/)
[![npm version](https://img.shields.io/npm/v/view-as-ai)](https://www.npmjs.com/package/view-as-ai)
[![CI](https://github.com/serbyte-development/view-as-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/serbyte-development/view-as-ai/actions/workflows/ci.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](https://github.com/serbyte-development/view-as-ai/blob/main/LICENSE)

[Try it online](https://www.serbyte.net/tools/seo/view-as-ai) · [Quick start](#quick-start) · [CLI](#cli) · [Node.js API](#nodejs-api) · [Python API](#python-api) · [How it works](#how-it-works)

View as AI is a free, open-source tool that reconstructs the text representation ChatGPT receives when browsing a website. It shows which headings, text, links, images, tables, and form controls are likely to be available to the model.

Use it to inspect deployed websites, audit content for AI search, or test a local development site before publishing. Everything runs locally, without an OpenAI account or API key.

![A website in a browser alongside its model-readable text representation](https://raw.githubusercontent.com/serbyte-development/view-as-ai/main/images/what-ai-sees-hero.webp)

## Quick start

Run from [npm](https://www.npmjs.com/package/view-as-ai):

```sh
npx view-as-ai https://example.com
```

Or from [PyPI](https://pypi.org/project/view-as-ai/) with [uv](https://docs.astral.sh/uv/):

```sh
uvx view-as-ai https://example.com
```

For a permanent CLI installation, use `npm install -g view-as-ai`, `pip install view-as-ai`, or `uv tool install view-as-ai`.

Standalone executables for macOS, Linux, and Windows (ARM64 and x64) are available on [GitHub Releases](https://github.com/serbyte-development/view-as-ai/releases). They require no Python or Node.js runtime and include SHA-256 checksums.

<details>
<summary>Standalone installers</summary>

macOS / Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/serbyte-development/view-as-ai/main/install.sh | sh
```

Windows PowerShell:

```powershell
irm 'https://raw.githubusercontent.com/serbyte-development/view-as-ai/main/install.ps1' | iex
```

The installers download and verify the matching executable.

</details>

## CLI

```sh
view-as-ai https://example.com
view-as-ai localhost:3000/pricing
view-as-ai ./page.html --base-url https://example.com
```

By default, the CLI produces a line-numbered preview with document-local link references, similar to ChatGPT's browsing output. For example, a pricing page might produce:

```text
Example Page (https://example.com/)
View as AI preview; Total lines: 5
L0: # Pricing
L1:
L2: Plans start at $19 per month.
L3:
L4: 【0†View plans】 [Button: Start trial]
```

### Output options

```sh
# Extract the page body
view-as-ai example.com --format text

# Use ordinary Markdown links
view-as-ai example.com --format text --markdown-links

# Return structured JSON
view-as-ai example.com --format json

# Save a preview to disk
view-as-ai example.com -o preview.txt
```

JSON output contains `url`, `title`, `text`, and `urls`, a map from reference IDs to their resolved URLs. The CLI also accepts HTML through stdin (`-`), follows HTTP redirects, and uses a 30-second default HTTP timeout. Run `view-as-ai --help` for all options.

## Node.js API

```sh
npm install view-as-ai
```

```js
import { viewAsAI } from "view-as-ai";

const page = await viewAsAI("https://example.com", {
  markdownLinks: true,
});

console.log(page.text);
```

`viewAsAI()` accepts a URL or an explicit local HTML file path and returns a promise resolving to `{ url, title, text, urls }`.

Parse HTML you already have without fetching a page:

```ts
import { parseHtml } from "view-as-ai";

const { text } = parseHtml(html, {
  baseUrl: "https://example.com",
  markdownLinks: true,
});
```

`parseHtml()` is synchronous and returns the same result structure. The npm package requires Node.js 20.19+ and runs entirely in JavaScript. It includes TypeScript declarations and requires no Python installation or standalone executable.

The [v2 migration guide](https://github.com/serbyte-development/view-as-ai/blob/v2.0.0/packages/npm/README.md#migrating-from-v1-to-v2) covers the removed binary helpers and options. See the [npm documentation](https://www.npmjs.com/package/view-as-ai#nodejs-api) for Next.js and Vercel integration, CLI usage, and supported platforms.

## Python API

```sh
pip install view-as-ai
```

```python
from view_as_ai import process_html, prune_html

html = "<h1>Pricing</h1><button>Start trial</button>"
page = process_html(prune_html(html), "https://example.com/pricing")

print(page.text)
```

`prune_html()` applies the same pruning rules as the CLI. `process_html()` converts HTML into a `PageContents` dataclass containing `url`, `title`, `text`, and `urls`. Both functions operate locally on supplied HTML.

Requires Python 3.11+. The package also exposes the `view-as-ai` command and `python -m view_as_ai`.

## How it works

View as AI fetches the original HTML, removes selected boilerplate, and converts the remaining document into model-readable text.

The formatter is based on OpenAI's public [`process_html()` implementation in gpt-oss](https://github.com/openai/gpt-oss/blob/750cfe908fdc9dd1f0e9bfcd92a4bb1adb0aa81c/gpt_oss/tools/simple_browser/page_contents.py). Since OpenAI's production browsing pipeline has evolved, we calibrated the parser against 109 native ChatGPT browsing captures across 16 page families, including controlled HTML experiments. The Python and TypeScript implementations share the saved calibration evidence and equivalent behavioral regression tests.

For each comparison, we saved the native page representation and independently fetched the source HTML. We processed that HTML with View as AI, investigated differences in content selection and formatting, and replayed earlier captures to check for regressions.

| Benchmark | Pages | Content-selection F1 |
| --- | ---: | ---: |
| Development corpus | 22 | 99.94% |
| Separate validation set | 6 | 98.34% |

These scores measure agreement in which content is retained. They are specific to the tested pages.

### What we found

- Content hidden with `display: none` can still appear in the model-readable text.
- Certain CSS class names and explicit ARIA roles can cause sections to be removed.
- Inline SVGs and images without descriptive alt or title attributes can be omitted.
- Browser-rendered DOM often produced a less accurate reconstruction than the original HTML on the tested pages.

For the full methodology, observed element behavior, and calibration evidence, read [How ChatGPT web browsing represents a webpage](https://github.com/serbyte-development/view-as-ai/blob/main/docs/how-chatgpt-sees-web-pages.md).

### Limitations

View as AI is an independent reconstruction of the observed page representation. It does not execute client-side JavaScript, traverse shadow DOM, or fetch iframe documents. Results can differ when ChatGPT receives different HTML or its extraction pipeline changes. Search indexing, rankings, and citation likelihood are outside the tool's scope.

## Development

```sh
uv sync --group dev
uv run pytest -q
uv run ruff check src tests
uv run ruff format --check src tests
uv build
```

For the Node.js package:

```sh
npm ci
npm run check:npm
npm run check:parity --workspace view-as-ai
```

The parity check uses the development Python environment to compare both implementations against saved origin HTML and native browsing captures.

The original formatter attribution and third-party license notices are preserved in [THIRD_PARTY_NOTICES.md](https://github.com/serbyte-development/view-as-ai/blob/main/THIRD_PARTY_NOTICES.md) and [licenses/](https://github.com/serbyte-development/view-as-ai/tree/main/licenses/).

Developed and maintained by [Serbyte Development](https://www.serbyte.net/).
