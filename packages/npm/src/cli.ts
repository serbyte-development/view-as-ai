import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { parseHtml, type ViewAsAIResult } from "./parser.js";
import { decodeLocalHtml, previewSource, remoteUrl, validateHttpUrl, validateTimeout } from "./source.js";

const HELP = [
  "Usage: view-as-ai [options] <source>",
  "",
  "Preview a website as an AI browsing model sees it.",
  "",
  "  source             Website, explicit local path (./page.html), or - for stdin.",
  "                     Bare domains use HTTPS.",
  "  --base-url URL      Base URL for relative links in local HTML",
  "  --format FORMAT    Output: line-numbered view (default), plain text, or JSON",
  "                     Choices: view, text, json",
  "  --markdown-links, --md-links",
  "                     Render model references as Markdown links",
  "  -o, --output FILE  Write output to a file",
  "  --timeout SECONDS  HTTP timeout (default: 30)",
  "  --version          Show version and exit",
  "  -h, --help         Show help and exit",
].join("\n");

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function usageError(error: unknown): number {
  console.error("view-as-ai: " + message(error));
  console.error("Usage: view-as-ai [options] <source>");
  return 2;
}

function formatResult(result: ViewAsAIResult, format: string): string {
  if (format === "json") return JSON.stringify(result, null, 2);
  if (format === "text") return result.text;

  // Python str.splitlines includes these Unicode line separators and omits a
  // trailing empty line caused by the final separator.
  const lines = result.text ? result.text.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/) : [];
  if (lines.at(-1) === "") lines.pop();
  return result.title + " (" + result.url + ")\n" +
    "View as AI preview; Total lines: " + lines.length + "\n" +
    lines.map((line, index) => "L" + index + ": " + line).join("\n");
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        "base-url": { type: "string" },
        format: { type: "string", default: "view" },
        "markdown-links": { type: "boolean" },
        "md-links": { type: "boolean" },
        output: { type: "string", short: "o" },
        timeout: { type: "string", default: "30" },
        version: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return usageError(error);
  }
  const { values, positionals } = parsed;
  try {
    if (values.help) {
      console.log(HELP);
      return 0;
    }
    if (values.version) {
      const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
      console.log("view-as-ai " + version);
      return 0;
    }
    if (positionals.length !== 1) return usageError("Expected exactly one source");
    const source = positionals[0]!;
    const format = values.format!;
    if (!["view", "text", "json"].includes(format)) {
      return usageError("--format must be view, text, or json");
    }
    const timeout = Number(values.timeout);
    try {
      validateTimeout(timeout);
    } catch {
      return usageError("--timeout must be a finite positive number");
    }
    const baseUrl = values["base-url"];
    if (baseUrl !== undefined) {
      try {
        validateHttpUrl(baseUrl);
      } catch {
        return usageError("--base-url must be an HTTP(S) URL with a hostname");
      }
      if (source !== "-" && remoteUrl(source)) {
        return usageError("--base-url applies only to local HTML files and stdin");
      }
    }
    const options = {
      timeout,
      markdownLinks: Boolean(values["markdown-links"] || values["md-links"]),
      ...(baseUrl !== undefined ? { baseUrl } : {}),
    };
    let result: ViewAsAIResult;
    let html: boolean;
    if (source === "-") {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
      result = parseHtml(decodeLocalHtml(Buffer.concat(chunks)), {
        ...options,
        baseUrl: baseUrl ?? "http://localhost/",
      });
      html = true;
    } else {
      ({ result, html } = await previewSource(source, options));
    }
    if (html && !result.text.trim()) {
      console.error("view-as-ai: no readable HTML text found; client-rendered JavaScript content is intentionally not executed.");
    }
    const output = formatResult(result, format) + "\n";
    if (values.output !== undefined) {
      await writeFile(values.output, output, "utf8");
    } else {
      await new Promise<void>((resolve, reject) => {
        process.stdout.write(output, (error) => error ? reject(error) : resolve());
      });
    }
    return 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "EPIPE") return 0;
    console.error("view-as-ai: " + message(error));
    return 1;
  }
}
