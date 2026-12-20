/**
 * View as AI formatter, ported from src/view_as_ai/parser.py.
 * Original formatter lineage: openai/gpt-oss, revision
 * 750cfe908fdc9dd1f0e9bfcd92a4bb1adb0aa81c (Apache-2.0).
 * See THIRD_PARTY_NOTICES.md and licenses/openai-gpt-oss.txt.
 */
import { DomUtils, parseDocument } from "htmlparser2";
import { Element, Text, isTag, isText, type ChildNode, type ParentNode } from "domhandler";
import { format, textContent } from "./format.js";
import { pruneDocument } from "./pruner.js";

export interface ViewAsAIResult {
  url: string;
  title: string;
  text: string;
  urls: Record<string, string>;
}

export interface ParseHtmlOptions {
  baseUrl?: string;
  markdownLinks?: boolean;
  title?: string;
}

const LINK_BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "dd", "div", "dl", "dt",
  "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6",
  "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section", "table",
  "td", "th", "tr", "ul",
]);
const ACTIVE_TAGS = new Set(["script", "style", "math", "template"]);
const EMPHASIS = new Set(["b", "strong", "i", "em"]);
const HEAD_TAGS = new Set(["base", "link", "meta", "title", "style", "script", "template"]);

function elements(root: ParentNode): Element[] {
  const stack = [...root.children].reverse();
  const result: Element[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    if (isTag(node)) result.push(node);
    if ("children" in node) {
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
    }
  }
  return result;
}

// Rebuild each parent's children in document order. This avoids repeated array
// searches, shifts and copies when many siblings are removed or unwrapped.
function rewrite(
  root: ParentNode,
  visit: (node: ChildNode) => ChildNode | "unwrap" | null,
): void {
  const pending: { node: ChildNode; parent: ParentNode }[] = [];
  function enqueue(from: ParentNode, to: ParentNode): void {
    for (let i = from.children.length - 1; i >= 0; i--) {
      pending.push({ node: from.children[i], parent: to });
    }
    from.children = [];
  }
  enqueue(root, root);
  while (pending.length) {
    const { node, parent } = pending.pop()!;
    const result = visit(node);
    if (result !== node) node.parent = node.prev = node.next = null;
    if (result === "unwrap") {
      if ("children" in node) enqueue(node, parent);
      continue;
    }
    if (result === null) continue;
    const previous = parent.children.at(-1) ?? null;
    result.parent = parent;
    result.prev = previous;
    result.next = null;
    if (previous) previous.next = result;
    parent.children.push(result);
    if ("children" in result) enqueue(result, result);
  }
}

function linkText(node: Element): string {
  const parts: string[] = [];
  const stack: (ChildNode | string)[] = [...node.children].reverse();
  while (stack.length) {
    const child = stack.pop()!;
    if (typeof child === "string") parts.push(child);
    else if (isText(child)) parts.push(child.data);
    else if (isTag(child)) {
      if (child.name === "code") {
        parts.push(format([child]));
        continue;
      }
      const block = LINK_BLOCK_TAGS.has(child.name);
      if (block) {
        parts.push(" ");
        stack.push(" ");
      }
      for (let i = child.children.length - 1; i >= 0; i--) stack.push(child.children[i]);
    }
  }
  return parts.join("").replace(/\s+/gu, " ");
}

function webUrl(value: string, base?: string): string | undefined {
  try {
    const url = new URL(value, base);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return undefined;
    // The Python formatter preserves explicitly authored absolute URLs.
    const clean = value.trimStart().replace(/[\t\r\n]/g, "");
    if (/^https?:\/\//i.test(clean)) return clean;
    if (clean.startsWith("//")) return url.protocol + clean;
    return url.href;
  } catch {
    return undefined;
  }
}

function domain(url: string): string {
  return new URL(url).host;
}

function replaceReferences(root: ParentNode, url: string, base: string): Record<string, string> {
  const urls: Record<string, string> = {};
  const ids = new Map<string, string>();
  const currentDomain = domain(url);
  function reference(target: string, label: string): string {
    let id = ids.get(target);
    if (id === undefined) {
      id = String(ids.size);
      ids.set(target, id);
      urls[id] = target;
    }
    const targetDomain = domain(target);
    return `【${id}†${label.replaceAll("†", "‡")}${targetDomain === currentDomain ? "" : `†${targetDomain}`}】`;
  }

  // Follow document order. Replacing an anchor also suppresses its descendants.
  rewrite(root, (node) => {
    if (!isTag(node)) return node;
    const attrs = node.attribs;
    if (node.name === "a" && attrs.href !== undefined) {
      const raw = linkText(node);
      const label = raw.trim();
      const imageOnly = !label && elements(node).some((child) => child.name === "img");
      if (label || imageOnly) {
        const target = attrs.href ? webUrl(attrs.href, base) : undefined;
        if (target) {
          return imageOnly ? null : new Text(`${/^\s/u.test(raw) ? " " : ""}${reference(target, label)} `);
        }
        if (/^mailto:/i.test(attrs.href)) {
          rewrite(node, (child) => isTag(child) && child.name === "img" ? null : child);
        }
        return "unwrap";
      }
    } else if (node.name === "img" || (node.name === "iframe" && attrs.src !== undefined)) {
      const src = attrs.src || "";
      const target = src ? webUrl(src, base) : undefined;
      const title = (attrs.title || "").replace(/\s+/gu, " ").trim();
      const alt = (attrs.alt || "").replace(/\s+/gu, " ").trim();
      if (node.name === "img") {
        const label = title || alt;
        return label ? new Text(` ${target ? reference(target, "Image: " + label) : "Image: " + label} `) : null;
      }
      if (target) {
        return new Text(` ${reference(target, title || "iframe")} `);
      }
    }
    return node;
  });
  return urls;
}

function prepareTables(root: ParentNode): void {
  for (const table of elements(root).filter((node) => node.name === "table")) {
    const rows = table.children.flatMap((node) => {
      if (!isTag(node)) return [];
      if (node.name === "tr") return [node];
      if (!["thead", "tbody", "tfoot"].includes(node.name)) return [];
      return node.children.filter((child): child is Element => isTag(child) && child.name === "tr");
    });
    rows.forEach((row, index) => {
      const cells = row.children.filter((node): node is Element =>
        isTag(node) && ["th", "td"].includes(node.name));
      for (const cell of cells) {
        for (const nested of elements(cell)) {
          if (!["td", "th"].includes(nested.name)) continue;
          let ancestor = nested.parent;
          while (ancestor && !(isTag(ancestor) && ancestor.name === "table")) {
            ancestor = ancestor.parent;
          }
          if (ancestor === table) DomUtils.prependChild(nested, new Text(" | "));
        }
      }
      if (cells.length > 1) {
        const separated: ChildNode[] = [];
        const lastCell = cells.at(-1);
        const cellSet = new Set(cells);
        for (const child of row.children) {
          separated.push(child);
          if (isTag(child) && cellSet.has(child) && child !== lastCell) {
            separated.push(new Text(" | "));
          }
        }
        for (let i = 0; i < separated.length; i++) {
          separated[i].parent = row;
          separated[i].prev = separated[i - 1] ?? null;
          separated[i].next = separated[i + 1] ?? null;
        }
        row.children = separated;
      }
      if (index === 0 && cells.length && cells.every((cell) => cell.name === "th")) {
        const separator = new Element("tr", {}, [new Text(cells.map(() => "---").join(" | "))]);
        DomUtils.append(row, separator);
      }
    });
    table.name = "div";
  }
}

export function markdownReferences(text: string, urls: Record<string, string>): string {
  return text.replace(/【(\d+)†([^】]*?)(?:†[^】]*)?】/gu, (match, id: string, label: string) => {
    const url = urls[id];
    if (url === undefined) return match;
    const escapedLabel = label.replace(/[\\[\]]/g, "\\$&");
    const escapedUrl = url.replace(/[\\()]/g, "\\$&");
    return `[${escapedLabel}](${escapedUrl})`;
  });
}

// Escape visible text after entity decoding, before inserting our own references.
function escapeMarkers(value: string): string {
  return value.replaceAll("【", "〖").replaceAll("】", "〗").replaceAll("◼", "◾");
}

function prepareDocument(root: ParentNode, url: string) {
  // With </head> and <body> omitted, htmlparser2 keeps visible content inside
  // head. Strip only leading metadata, just as for an HTML fragment.
  const html = root.children.find((node): node is Element => isTag(node) && node.name === "html") ?? root;
  const head = html.children.find((node): node is Element => isTag(node) && node.name === "head");
  const metadata = new Set<Element>();
  for (const child of (head ?? html).children) {
    if (isText(child) && child.data.trim()) break;
    if (!isTag(child)) continue;
    if (!HEAD_TAGS.has(child.name) && !(head && child.name === "noscript")) break;
    metadata.add(child);
  }

  let title: string | undefined;
  let baseUrl: string | undefined;
  rewrite(root, (node) => {
    if (isText(node)) node.data = escapeMarkers(node.data);
    if (!isTag(node)) return node;
    if (ACTIVE_TAGS.has(node.name)) return null;
    if (node.name === "head") return "unwrap";

    const attrs = node.attribs;
    if (node.name === "title") title ??= escapeMarkers(textContent(node));
    if (node.name === "base" && attrs.href !== undefined) baseUrl ??= webUrl(attrs.href, url) ?? url;
    if (metadata.has(node)) return null;
    if (attrs.title) attrs.title = escapeMarkers(attrs.title);
    if (attrs.alt) attrs.alt = escapeMarkers(attrs.alt);
    if (attrs.placeholder) attrs.placeholder = escapeMarkers(attrs.placeholder);
    return node;
  });
  return { title: title ?? domain(url), baseUrl: baseUrl ?? url };
}

/** Parse supplied HTML locally, without network requests or JavaScript execution. */
export function parseHtml(html: string, options: ParseHtmlOptions = {}): ViewAsAIResult {
  if (typeof html !== "string") throw new TypeError("parseHtml html must be a string");
  const url = options.baseUrl ?? "http://localhost/";
  if (!webUrl(url)) throw new TypeError("baseUrl must be an HTTP(S) URL with a hostname");
  const root = parseDocument(html, { recognizeSelfClosing: true });
  pruneDocument(root);
  const { title, baseUrl } = prepareDocument(root, url);
  rewrite(root, (node) => {
    if (!isTag(node)) return node;
    if (node.name === "input") {
      const placeholder = (node.attribs.placeholder || "").replace(/\s+/gu, " ").trim();
      return new Text(placeholder ? `[Input: ${placeholder}]` : "[Input]");
    } else if (node.name === "select") {
      return new Text("[Select]");
    } else if (node.name === "button") {
      // Decide before stripping SVG or transforming nested controls.
      if (node.children.some(isTag)) return "unwrap";
      const label = textContent(node, " ").replace(/\s+/gu, " ").trimStart();
      return label ? new Text(`[Button: ${label}]`) : null;
    }
    if (node.name === "svg") return null;
    else if (node.name === "form") node.name = "div";
    return node;
  });
  const urls = replaceReferences(root, url, baseUrl);
  prepareTables(root);
  rewrite(root, (node) => isTag(node) && EMPHASIS.has(node.name) ? "unwrap" : node);
  const text = format(root.children);
  return { url, title: options.title || title, text: options.markdownLinks ? markdownReferences(text, urls) : text, urls };
}
