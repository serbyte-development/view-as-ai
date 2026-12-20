---
summary: "Native TypeScript npm runtime architecture, dependency selection, API contracts, distribution, and Python parity gates."
paths:
  - packages/npm/src/
  - packages/npm/package.json
  - packages/npm/bin/
  - packages/npm/tsconfig.json
  - packages/npm/scripts/
  - packages/npm/test/
  - .github/workflows/ci.yml
---

# Native Node.js runtime

## Dependency research

The Node package originally downloaded a version-matched PyInstaller executable and launched it
as a subprocess. That architecture made install/runtime network access and platform-specific
artifacts necessary, and prevented direct HTML parsing inside the Node process. The native port
replaces those boundaries while retaining the independently maintained Python implementation.

Research and selection, 2026-12-12:

| Candidate | Decision |
| --- | --- |
| [htmlparser2](https://github.com/fb55/htmlparser2) 12.0.0 | Tolerant HTML parsing, entity decoding, typed mutable tree, familiar malformed-table recovery. Fits the existing libxml-style extraction better than a browser DOM assumption. |
| [domhandler](https://github.com/fb55/domhandler) 6.0.1 | Direct dependency for the node classes and types used by the port. Already part of htmlparser2's dependency tree. |
| [parse5](https://github.com/inikulin/parse5) | Standards-oriented HTML5 tree construction is valuable for browser semantics, but can move malformed table content. The existing lxml calibration targets origin extraction. |
| Cheerio, browser DOM emulation | Unnecessary selector APIs and additional runtime dependencies. Direct node traversal suffices. |
| [Turndown](https://github.com/mixmark-io/turndown), html-to-text | Generic converters implement different Markdown, escaping, link, and control policies. A dedicated formatter provides explicit parity for these project-specific rules. |
| Node built-ins | Native [fetch](https://nodejs.org/learn/getting-started/fetch), URL, TextDecoder, fs, util.parseArgs, and node:test replace HTTP, filesystem, CLI, and test dependencies. |

The npm registry confirmed TypeScript 7.0.2, htmlparser2 12.0.0, and domhandler 6.0.1.
[TypeScript 7](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) uses a native
compiler at development/build time. Its compiled JavaScript and declaration files are the runtime
distribution; TypeScript and its platform binaries are dev dependencies only. htmlparser2 12
requires Node >=20.19.0, which sets the package's minimum Node version. The selected runtime
dependencies use MIT (`htmlparser2`) and BSD-2-Clause (`domhandler`) licenses, and the installed dependency audit reported zero vulnerabilities
at the time of selection.

## Runtime

- `parser.ts`: synchronous `parseHtml(html, {baseUrl, markdownLinks, title})`; one tolerant DOM
  parse, calibrated pruning, control and reference transformations, and formatting. It performs no I/O.
  Tree transformations rebuild children in document order to avoid repeated sibling-array mutations.
  Keep DOM checks structural with `isTag` and `isText`. npm can resolve separate copies of
  `domhandler` for this package and htmlparser2, which makes `instanceof` silently miss nodes.
  When HTML omits `</head><body>`, htmlparser2 can put visible content inside `head`.
  Only leading metadata is discarded. Reference markers are escaped after entity decoding.
- `pruner.ts`: iterative traversal and the Python pruning policy, with descendant facts collected
  before deletion.
- `format.ts`: project-specific Markdown-like text, word boundaries, lists, tables, code, and
  whitespace. Traversal is iterative and text chunks are joined once per output line.
- `source.ts`: async `viewAsAI(source, options)` handles HTTP fetches and explicit local file
  paths. It follows redirects, validates content type, decodes response encoding, honors timeout
  and cancellation, and returns the same result as the HTML parser.
  Bare domains use HTTPS; localhost and loopback addresses use HTTP. Other HTTP servers use an
  explicit `http://` URL. The runtime does not maintain private/reserved IP address tables.
- Native HTTP fetching targets public static websites. The package provides no custom cookie jar,
  authentication, or proxy handling. Timeout covers the entire HTTP request, including redirects
  and response body.
- `cli.ts`: native CLI with URL, explicit file, stdin, numbered/text/JSON output, Markdown
  references, and output files.

Both public functions return `{url, title, text, urls}`. The API's existing `timeout`,
`signal`, and `markdownLinks` options remain supported. The binary-specific API, `maxBuffer`, and
environment variables have been removed. The native API returns objects directly and avoids
serializing each result to enforce the former subprocess output limit.
A caller can also await the synchronous parseHtml result.
The default base URL for raw/local HTML is `http://localhost/`.

The package is intended for trusted local use or caller-controlled network policy. An endpoint
accepting arbitrary URLs must enforce SSRF protection and disallow local file inputs.

## Verification and distribution

```sh
npm run check:npm
npm run check:parity --workspace view-as-ai
```

The parity command requires the repository's Python development environment. It uses saved
immutable origin/native captures and the existing ledger rules, checks native sentinel counts,
and compares Python and TypeScript outputs, URLs and titles. The strict archive gate permits
whitespace and local reference numbering differences only. The npm unit tests do not require Python.

The port's initial replay produced 441 TypeScript HTML verified matches, zero regressions, the same
three known historical mismatches, and all six golden fixtures matched. Across 287 distinct HTML
origins, 286 were exactly equal to Python and one differed only in layout. Six verified
literal/rejected HTTP rows were bypassed after hash validation and are excluded from TypeScript
parity counts. HTTP unit tests cover literal and rejected response behavior.

The npm package uses TypeScript 7's `tsc` for ESM JavaScript and declarations, copies license
notices, and publishes a checked-in executable bin wrapper, the compiled CLI/library and TypeScript
source. The wrapper exists before the build so npm can create workspace executable links during
clean installs. It owns CLI startup and EPIPE handling, and the CLI tests execute that same wrapper.
The compiled CLI module exports `main()` without an additional executable startup path.
The npm package has no postinstall script or dependency on standalone release artifacts.
The version check keeps npm and Python aligned. Version 2.0.0 introduces the native Node runtime
and removes the binary-specific API.
