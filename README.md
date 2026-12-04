# View as AI - see how AI views your website

[Try it](#try-it) • [CLI](#cli) • [Node.js API](#nodejs-api) • [Python API](#python-api) • [Methodology](#methodology)

[![CI](https://github.com/Serbyte-Development/view-as-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Serbyte-Development/view-as-ai/actions/workflows/ci.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)

## The problem

When ChatGPT browses a webpage, the model does not receive your raw HTML or the visual page you see in a browser. The page is transformed into a compact, Markdown-like model representation first: headings, prose, links, images, controls, tables, and selected surrounding context.

That makes a basic SEO and development question surprisingly hard to answer:

**What does AI actually see when it opens my website?**

## The solution

**View as AI** locally reconstructs the model-readable page representation observed in ChatGPT's `web.run open()` output, so you can inspect the information an AI browsing model is likely to receive without making an OpenAI API call.

## What you see vs. what the model sees

<table>
<tr>
<td align="center" width="50%">

**What you think AI sees**

</td>
<td align="center" width="50%">

**What the model sees**

</td>
</tr>
<tr>
<td colspan="2">

<img src="./images/what-ai-sees-hero.webp" alt="Side-by-side comparison of a SaaS homepage. Left: the visual page a browser user sees, with navigation, a hero, calls to action, and a dashboard preview. Right: the compact Markdown-like representation an AI browsing model receives, with a heading, prose, a button, and a citation link." width="100%">

</td>
</tr>
</table>

The exact output varies by page and by the browsing system. View as AI targets **information presence, omission, ordering, links, images, controls, and tables**. Exact Markdown shape, whitespace, reference numbering, and line layout are secondary.

For the observed pipeline, calibration evidence, known element behavior, and the parts of OpenAI's browsing stack we still cannot see, read **[How ChatGPT web browsing represents a webpage](./docs/how-chatgpt-sees-web-pages.md)**.

## Try it

**macOS / Linux**

```sh
curl -fsSL https://raw.githubusercontent.com/Serbyte-Development/view-as-ai/main/run.sh | sh -s -- example.com
```

**Windows PowerShell**

```powershell
& ([scriptblock]::Create((irm 'https://raw.githubusercontent.com/Serbyte-Development/view-as-ai/main/run.ps1'))) 'example.com'
```

The launcher detects your operating system and CPU architecture, downloads the matching standalone executable from the latest GitHub Release, verifies its SHA-256 checksum, runs it, and removes the temporary copy.

## CLI

```sh
view-as-ai example.com
```

Common options: `--format text`, `--format json`, `--markdown-links` (or `--md-links`),
`-o preview.txt`, or pass a local HTML file with `--base-url`. Run `view-as-ai --help` for the
complete interface.

Native `web.run open()` returns line-numbered output, so `view` mirrors it with `L<n>:` prefixes:

```text
Example Domain (https://example.com/)
View as AI preview; Total lines: 5
L0: # Example Domain
L1:
L2: This domain is for use in documentation examples without needing permission. Avoid use in operations.
L3:
L4: 【0†Learn more†iana.org】
```

Use `--format text` when you want only the parsed page body without the tool-style line-number wrapper.

Use `--markdown-links` when you want ordinary Markdown links instead of native-style model
references. For example, `【0†Learn more†iana.org】` becomes
`[Learn more](https://iana.org/domains/example)`. This only changes presentation; the page is
fetched, pruned, and parsed the same way.

`--format json` returns the page URL, model-readable text, title, and the reference URL map:

```json
{
  "url": "https://example.com/",
  "text": "# Example Domain\n\n...",
  "title": "Example Domain",
  "urls": {
    "0": "https://iana.org/domains/example"
  }
}
```

The CLI follows HTTP redirects, parses `text/html`, exposes `text/plain` or a missing
`Content-Type` literally, rejects other response media types, and uses a 30-second default
timeout.

<details>
<summary><strong>Install permanently or use the Python package</strong></summary>

Install the standalone executable:

```sh
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/Serbyte-Development/view-as-ai/main/install.sh | sh
```

```powershell
# Windows PowerShell
irm 'https://raw.githubusercontent.com/Serbyte-Development/view-as-ai/main/install.ps1' | iex
```

The installer downloads the verified binary for your platform. No Python runtime is required. Releases include SHA-256 checksums and binaries for macOS ARM64/x64, Linux ARM64/x64, and Windows ARM64/x64.

Run directly from PyPI with uv or pipx:

```sh
uvx view-as-ai https://example.com
pipx run view-as-ai https://example.com
```

Install the Python CLI or library:

```sh
uv tool install view-as-ai
uv add view-as-ai
```

Requires Python 3.11+. `python -m view_as_ai` exposes the same CLI.

</details>

## Node.js API

```sh
npm install view-as-ai
```

```js
import { viewAsAI } from "view-as-ai";

const page = await viewAsAI("https://example.com");
console.log(page.text);
```

`viewAsAI()` returns `{ url, text, title, urls }`. The npm package installs the matching verified
standalone executable, so Python is not required.

For a Next.js Route Handler on Vercel, use the default Node.js runtime. Keep `view-as-ai` external
and include `node_modules/view-as-ai/vendor/**/*` with `outputFileTracingIncludes` so the installed
Linux executable is bundled into the function. The npm package README includes the complete
`route.ts` and `next.config.ts` example.

## Python API

```python
from view_as_ai import process_html, prune_html

html = "<h1>Pricing</h1><button>Start trial</button>"
page = process_html(prune_html(html), "https://example.com/pricing")

print(page.title)
print(page.text)
print(page.urls)
```

`process_html()` is pure and performs no I/O. It returns a `PageContents` dataclass with `url`, `text`, `title`, and `urls` fields. `prune_html()` applies the conservative provider-style pruning used by the CLI.

## Methodology

### Foundation

View as AI was built on OpenAI’s open-source HTML formatter, specifically the [`process_html()` implementation](https://github.com/openai/gpt-oss/blob/750cfe908fdc9dd1f0e9bfcd92a4bb1adb0aa81c/gpt_oss/tools/simple_browser/page_contents.py) released with gpt-oss. OpenAI’s production browsing pipeline has since evolved, requiring additional calibration.

### Data collection

We collected native ChatGPT browsing captures across 16 page families and developed a dedicated test website containing hundreds of controlled HTML experiments covering semantic elements, CSS classes, ARIA attributes, visibility, images, links, and form controls.

We developed a custom `web_search` CLI that uses an authenticated Codex session to send page-opening requests directly to OpenAI’s search service and retrieve structured responses without model-generated summaries.

We also used dedicated subagents instructed to return native `web.run` output verbatim. These responses were programmatically saved alongside independently fetched origin HTML.

### Calibration

We processed the same HTML through View as AI and compared the outputs. Each discrepancy was investigated through controlled experiments to determine which HTML structures caused content to be preserved, removed, or transformed.

The parser was refined iteratively, with previous captures replayed to detect regressions.

### Validation

View as AI achieved a content-selection F1 score of **99.94%** across its 22-page development benchmark and **98.34%** across a separate six-page validation set.

These scores measure agreement in content selection. Exact output can vary because of changes to OpenAI’s production pipeline, crawling behavior, and upstream processing.

View as AI uses origin HTML without executing client-side JavaScript, traversing shadow DOM, or fetching iframe documents. Its scope is page representation; search ranking, indexing, and citation likelihood are outside scope.

For the detailed calibration evidence and known limitations, see [How ChatGPT web browsing represents a webpage](./docs/how-chatgpt-sees-web-pages.md).

## Verification and maintenance

```sh
uv sync --group dev
uv run pytest -q
uv run ruff check src tests
uv run ruff format --check src tests
uv build
```

Routine maintenance is evidence-driven: reproduce meaningful information differences against native output, add the smallest generic fix, and preserve conservative pruning. The installed wheel contains the runtime package and required third-party attribution files.

## Source lineage and attribution

The formatter began from OpenAI's public `gpt-oss` `gpt_oss/tools/simple_browser/page_contents.py` at revision `750cfe908fdc9dd1f0e9bfcd92a4bb1adb0aa81c` and was adapted for View as AI's standalone parser and empirical calibration. OpenAI source attribution, the upstream Apache-2.0 license, and dependency notices are preserved in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `licenses/`.

View as AI is distributed under [GPL-3.0-or-later](LICENSE).

Developed & maintained by [Serbyte Development](https://www.serbyte.net/) · [GitHub](https://github.com/Serbyte-Development)
