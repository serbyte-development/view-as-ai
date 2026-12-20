# view-as-ai

Preview the content available to AI browsing tools and convert public webpages or supplied HTML
into Markdown-like text. Extraction is calibrated against saved ChatGPT browsing captures;
actual provider output can vary.

[npm](https://www.npmjs.com/package/view-as-ai) · [PyPI](https://pypi.org/project/view-as-ai/) · [Try it online](https://www.serbyte.net/tools/seo/view-as-ai) · [Source and methodology](https://github.com/serbyte-development/view-as-ai)

## Node.js API

```sh
npm install view-as-ai
```

```js
import { viewAsAI } from "view-as-ai";

const result = await viewAsAI("https://example.com");
console.log(result.text);
```

The result contains `url`, `title`, `text`, and the reference `urls` map. Use
`{ markdownLinks: true }` to convert native-style references into Markdown links.

Requires Node.js 20.19 or newer. The TypeScript implementation is distributed as JavaScript with
generated type declarations. It runs without Python, a browser, standalone binaries, or install scripts.

### Parse existing HTML

```ts
import { parseHtml } from "view-as-ai";

const { text, title, urls } = parseHtml(html, {
  baseUrl: "https://example.com/pricing",
  markdownLinks: true,
});
```

`parseHtml()` synchronously parses an HTML string and returns the same result structure as
`viewAsAI()`. The optional `baseUrl` resolves relative references (defaults to
`http://localhost/`), and `title` can override the extracted page title. It performs no I/O.

`viewAsAI(source, options)` accepts a URL or explicit local file path such as `./page.html`.
Its options also include `timeout` in seconds for the entire HTTP request, including redirects
and response body (default 30), and an abort `signal`.
`baseUrl` applies to local file input only.

Bare domains use HTTPS. `localhost` and loopback addresses use HTTP for local development.
Include `http://` explicitly for other HTTP servers, such as LAN addresses.

HTTP fetching uses native Node.js `fetch` and is intended for public static websites.
The package provides no custom cookie jar, authentication, or proxy handling.

### Next.js on Vercel

Use a normal Node.js Route Handler. The example below uses a trusted URL. For a public endpoint,
prevent untrusted input from accessing local files or internal network resources. Enforce an HTTP(S)
URL policy and protect against server-side request forgery, including DNS resolution and redirects,
before passing user-supplied URLs to the package.

```ts
// app/api/view-as-ai/route.ts
import { viewAsAI } from "view-as-ai";

export async function GET() {
  const result = await viewAsAI("https://example.com", { timeout: 20 });
  return Response.json(result);
}
```

The default Node.js runtime works with ordinary package imports. No binary tracing configuration is
required.

## CLI

```sh
npx view-as-ai https://example.com
```

For a Next.js app before deployment:

```sh
npm run dev
npx view-as-ai localhost:3000
npx view-as-ai localhost:3000/pricing
```

Or keep it in the project:

```sh
npm install --save-dev view-as-ai
```

```json
{
  "scripts": {
    "ai:view": "view-as-ai localhost:3000"
  }
}
```

Then run `npm run ai:view` while the Next.js dev server is running.

The CLI uses the same native Node.js parsing pipeline as the library:

```sh
npx view-as-ai localhost:3000 --format text
npx view-as-ai localhost:3000 --format json
npx view-as-ai ./page.html --base-url https://example.com --markdown-links
npx view-as-ai localhost:3000 -o preview.txt
```

Use `-` as the source to read HTML from stdin. Run `npx view-as-ai --help` for all options.
The package runs on platforms supported by its Node.js version.

View as AI reads the HTTP response your app serves. It does not execute client-side JavaScript,
which makes it useful for finding pages whose meaningful content is missing from the initial HTML.

Source, calibration methodology, and standalone release artifacts:
[Serbyte-Development/view-as-ai](https://github.com/Serbyte-Development/view-as-ai).

### Migrating from v1 to v2

`viewAsAI()`, the CLI, and the result structure remain available. The binary-specific
`prepareBinary()`, `binaryPath`, `maxBuffer`, and binary-related environment variables have been removed.
The native API returns parsed objects directly, so the subprocess output buffer limit no longer applies.
Bare LAN addresses now default to HTTPS; use an explicit `http://` URL when needed.
Remove previous Next.js executable tracing configuration.
