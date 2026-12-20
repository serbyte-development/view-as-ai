import { readFile } from "node:fs/promises";

import { parseHtml, type ParseHtmlOptions, type ViewAsAIResult } from "./parser.js";

export interface ViewAsAIOptions extends ParseHtmlOptions {
  /** HTTP request timeout in seconds. Defaults to 30. */
  timeout?: number;
  signal?: AbortSignal;
}

const DEFAULT_BASE_URL = "http://localhost/";
const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
  "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

export function validateHttpUrl(value: string): URL {
  if (!/^https?:\/\/[^/\\?#\s]/i.test(value)) {
    throw new Error("Invalid URL: expected http:// or https:// with a hostname");
  }
  try {
    const url = new URL(value);
    if (!url.hostname) throw new Error("Missing hostname");
    return url;
  } catch (cause) {
    throw new Error("Invalid URL: " + value, { cause });
  }
}

/** Bare names are remote even when an identically named local file exists. */
export function remoteUrl(source: string): URL | null {
  if (typeof source !== "string" || !source.trim()) {
    throw new TypeError("viewAsAI source must be a non-empty string");
  }
  if (/^(?:\/|\.{1,2}[/\\]|\\\\|[a-z]:[/\\])/i.test(source)) return null;

  const explicit = /^(https?):\/*/i.exec(source);
  if (explicit) {
    return validateHttpUrl(explicit[1]!.toLowerCase() + "://" + source.slice(explicit[0].length));
  }
  if (/^https?\/\//i.test(source)) {
    throw new Error("Invalid URL: expected http:// or https://");
  }
  if (source.includes("://")) {
    throw new Error("Invalid URL: only http:// and https:// URLs are supported");
  }
  const url = validateHttpUrl("https://" + source);
  // Local development keeps its HTTP shorthand; other hosts default to HTTPS.
  const local = url.hostname === "localhost" || url.hostname === "[::1]" ||
    /^127\.\d+\.\d+\.\d+$/.test(url.hostname);
  return local ? validateHttpUrl("http://" + source) : url;
}

export function validateTimeout(timeout: number): void {
  if (!Number.isFinite(timeout) || timeout <= 0) {
    throw new TypeError("viewAsAI timeout must be a finite positive number");
  }
}

function decodeResponse(bytes: ArrayBuffer, contentType: string): string {
  const charset = /;\s*charset\s*=\s*(?:"([^"]*)"|'([^']*)'|([^;\s]*))/i.exec(contentType);
  const encoding = charset?.[1] ?? charset?.[2] ?? charset?.[3] ?? "utf-8";
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(encoding);
  } catch {
    decoder = new TextDecoder("utf-8");
  }
  return decoder.decode(bytes);
}

export function decodeLocalHtml(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
}

function requestError(error: unknown, url: URL): Error {
  let cause: unknown = error;
  while (cause instanceof Error) {
    const code = (cause as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
      return new Error("Could not resolve host: " + url.hostname, { cause: error });
    }
    if (code === "ECONNREFUSED") {
      return new Error("Connection refused: " + url.hostname, { cause: error });
    }
    if (cause.message === "redirect count exceeded") {
      return new Error("Too many redirects: " + url.href, { cause: error });
    }
    if (cause instanceof AggregateError) {
      const refused = cause.errors.some((item: NodeJS.ErrnoException) => item?.code === "ECONNREFUSED");
      if (refused) return new Error("Connection refused: " + url.hostname, { cause: error });
    }
    cause = cause.cause;
  }
  return new Error("Could not connect to host: " + url.hostname, { cause: error });
}

async function fetchSource(url: URL, timeout: number, signal?: AbortSignal) {
  // Node timers use signed 32-bit millisecond delays.
  const deadline = AbortSignal.timeout(Math.min(2_147_483_647, Math.ceil(timeout * 1000)));
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: requestSignal,
      headers: {
        "User-Agent": DEFAULT_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    }).catch((error: unknown) => { throw requestError(error, url); });

    const contentType = response.headers.get("content-type") ?? "";
    const mediaType = contentType.split(";", 1)[0]!.trim().toLowerCase();
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error("HTTP " + response.status + " " + response.statusText + ": " + response.url);
    }
    if (mediaType !== "text/html" && mediaType !== "text/plain" && mediaType !== "") {
      await response.body?.cancel().catch(() => {});
      throw new Error("Expected HTML or text/plain; received " + mediaType);
    }
    const bytes = await response.arrayBuffer();
    return {
      text: decodeResponse(bytes, contentType),
      url: response.url,
      html: mediaType === "text/html",
    };
  } catch (error) {
    signal?.throwIfAborted();
    if (deadline.aborted) {
      throw new Error("Request timed out: " + url.hostname, { cause: error });
    }
    throw error;
  }
}

/** Shared source handling for the CLI, which also needs the response mode. */
export async function previewSource(
  source: string,
  options: ViewAsAIOptions = {},
): Promise<{ result: ViewAsAIResult; html: boolean }> {
  const remote = remoteUrl(source);
  if (source === "-") throw new Error("stdin is only supported by the CLI");
  const timeout = options.timeout ?? 30;
  validateTimeout(timeout);
  options.signal?.throwIfAborted();

  if (options.baseUrl !== undefined) {
    validateHttpUrl(options.baseUrl);
    if (remote) throw new Error("--base-url applies only to local HTML files and stdin");
  }
  const loaded = remote
    ? await fetchSource(remote, timeout, options.signal)
    : {
        text: decodeLocalHtml(await readFile(source, { signal: options.signal })),
        url: options.baseUrl ?? DEFAULT_BASE_URL,
        html: true,
      };
  options.signal?.throwIfAborted();
  const result = loaded.html
    ? parseHtml(loaded.text, { ...options, baseUrl: loaded.url })
    : { url: loaded.url, title: "", text: loaded.text.replace(/[\r\n]+$/, ""), urls: {} };
  return { result, html: loaded.html };
}

export async function viewAsAI(
  source: string,
  options: ViewAsAIOptions = {},
): Promise<ViewAsAIResult> {
  const { result } = await previewSource(source, options);
  return result;
}
