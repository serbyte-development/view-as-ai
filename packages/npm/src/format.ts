import { isTag, isText, type Element, type Text, type ChildNode, type ParentNode } from "domhandler";

const WORD_START = /^[\p{L}\p{N}_]/u;
const WORD_END = /[\p{L}\p{N}_]$/u;

export function textContent(root: ParentNode, separator = "", spaces?: Set<Text>, preserveBreaks = false): string {
  const stack = [...root.children].reverse();
  const text: string[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    if (isText(node)) text.push(node.data + (spaces?.has(node) ? " " : ""));
    else if (preserveBreaks && isTag(node) && node.name === "br") text.push("\n");
    else if ("children" in node) {
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
    }
  }
  return text.join(separator);
}

/** Whitespace and line boundaries for the calibrated model-readable text format. */
class Writer {
  private lines: string[] = [];
  private current: string[] = [];
  private pendingLines = 0;
  private pendingSpace = false;
  private listMarker = false;
  quoteDepth = 0;

  break(count: number, force = false): void {
    if (this.listMarker && !force) return;
    this.pendingLines = force
      ? Math.min(2, this.pendingLines + count)
      : Math.max(count, this.pendingLines);
    this.pendingSpace = false;
  }

  private flush(): void {
    if (!this.pendingLines) return;
    this.finishLine();
    if (this.lines.length && this.pendingLines > 1) {
      const previousQuoteDepth = this.lines.at(-1)?.match(/^(?:> ?)+/)?.[0].replace(/ /g, "").length ?? 0;
      this.lines.push(">".repeat(Math.min(previousQuoteDepth, this.quoteDepth)));
    }
    this.pendingLines = 0;
    this.pendingSpace = false;
    this.listMarker = false;
  }

  private finishLine(): void {
    const line = this.current.join("").trimEnd();
    if (line) this.lines.push(line);
    this.current = [];
  }

  private write(value: string, preserveIndent = false): void {
    this.flush();
    if (!this.current.length && this.quoteDepth) this.current.push("> ".repeat(this.quoteDepth));
    if (this.pendingSpace && this.current.length && !/\s/u.test(this.current.at(-1)!.slice(-1))) {
      this.current.push(" ");
    }
    this.pendingSpace = false;
    const part = preserveIndent || this.current.length ? value : value.trimStart();
    if (part) this.current.push(part);
    this.listMarker = false;
  }

  text(value: string): void {
    const normalized = value.replace(/\s+/gu, " ");
    const content = normalized.trim();
    if (!content) {
      if (normalized) this.pendingSpace = true;
      return;
    }
    if (normalized.startsWith(" ")) this.pendingSpace = true;
    this.write(content);
    this.pendingSpace = normalized.endsWith(" ");
  }

  literal(value: string): void {
    this.write(value);
  }

  closeStrike(): void {
    // Keep Markdown strike delimiters attached to their content, moving any
    // trailing separator to the outside as the existing formatter does.
    const space = this.pendingSpace;
    this.pendingSpace = false;
    this.literal("~~");
    this.pendingSpace = space;
  }

  marker(value: string): void {
    this.write(value, true);
    this.listMarker = true;
  }

  preformatted(value: string): void {
    this.break(2);
    this.flush();
    const lines = value.replace(/\r\n?/g, "\n").replace(/^\n/, "").replace(/\n+$/, "").split("\n");
    for (const line of lines) this.lines.push("> ".repeat(this.quoteDepth) + "    " + line.trimEnd());
    this.pendingSpace = false;
    // A subsequent block needs exactly one blank separator.
    this.pendingLines = 2;
  }

  finish(): string {
    this.finishLine();
    const text = this.lines.join("\n").replace(/\n(?:[ \t]*\n)+/g, "\n\n").replace(/^\n+|\n+$/g, "");
    return text.split("\n").map((line) => {
      if (!line || line.startsWith("    ") || line.includes("`")) return line;
      const indent = line.match(/^[ \t]*/)?.[0] ?? "";
      return indent + line.slice(indent.length).replace(/[ \t]+/g, " ");
    }).join("\n");
  }
}

interface ListState {
  tag: "ul" | "ol";
  number: number;
}

type Event = { node: ChildNode; closing: boolean };

function superscript(node: Element): string | undefined {
  if (!["sup", "sub"].includes(node.name) || !node.children.every(isText)) {
    return undefined;
  }
  const value = textContent(node);
  return /^[\p{L}\p{N}_-]+$/u.test(value) ? (node.name === "sup" ? "^{" : "_{") + value + "}" : undefined;
}

// The Python formatter inserts a separator between word characters separated
// by HTML tags before converting the markup. Track those original boundaries,
// including closing code/abbr tags, without serializing or reparsing the DOM.
function wordSpaces(nodes: ChildNode[]): Set<Text> {
  const spaces = new Set<Text>();
  const events: Event[] = nodes.slice().reverse().map((node) => ({ node, closing: false }));
  let previous: Text | undefined;
  let boundary = false;
  while (events.length) {
    const { node, closing } = events.pop()!;
    if (isText(node)) {
      if (!node.data) continue;
      if (boundary && previous && WORD_END.test(previous.data) && WORD_START.test(node.data)) {
        spaces.add(previous);
      }
      previous = node;
      boundary = false;
      continue;
    }
    if (isTag(node) && superscript(node) !== undefined) {
      previous = undefined;
      boundary = false;
      continue;
    }
    boundary = true;
    if (!closing && "children" in node) {
      events.push({ node, closing: true });
      for (let i = node.children.length - 1; i >= 0; i--) {
        events.push({ node: node.children[i], closing: false });
      }
    }
  }
  return spaces;
}

/**
 * Convert the already-pruned, reference-annotated DOM to readable text.
 * The explicit event stack handles deeply nested HTML without recursion.
 */
export function format(nodes: ChildNode[]): string {
  const writer = new Writer();
  const spaces = wordSpaces(nodes);
  const nodeText = (node: Text) => node.data + (spaces.has(node) ? " " : "");
  const lists: ListState[] = [];
  const abbreviations = new Map<string, string>();
  const events: Event[] = nodes.slice().reverse().map((node) => ({ node, closing: false }));
  while (events.length) {
    const { node, closing } = events.pop()!;
    if (isText(node)) {
      writer.text(nodeText(node));
      continue;
    }
    if (!isTag(node)) {
      if ("children" in node) {
        for (let i = node.children.length - 1; i >= 0; i--) {
          events.push({ node: node.children[i], closing: false });
        }
      }
      continue;
    }
    const tag = node.name;
    if (["head", "script", "style", "template", "math", "svg", "img"].includes(tag)) continue;
    if (!closing) {
      if (tag === "pre") {
        writer.preformatted(textContent(node, "", spaces, true));
        continue;
      }
      const exponent = superscript(node);
      if (exponent !== undefined) {
        writer.literal(exponent);
        continue;
      }
      if (tag === "br") {
        writer.break(1, true);
        continue;
      }
      if (tag === "hr") {
        writer.break(2);
        writer.literal("* * *");
        writer.break(2);
        continue;
      }
      events.push({ node, closing: true });
      for (let i = node.children.length - 1; i >= 0; i--) {
        events.push({ node: node.children[i], closing: false });
      }
    }

    if (/^h[1-6]$/.test(tag)) {
      writer.break(2);
      if (!closing) writer.literal("#".repeat(Number(tag[1])) + " ");
    } else if (tag === "p" || tag === "div") {
      writer.break(2);
    } else if (tag === "tr") {
      if (closing) writer.break(1);
    } else if (tag === "ul" || tag === "ol") {
      if (!closing) {
        if (!lists.length) writer.break(2);
        const start = Number.parseInt(node.attribs.start ?? "1", 10);
        lists.push({ tag, number: (Number.isFinite(start) ? start : 1) - 1 });
      } else {
        lists.pop();
        writer.break(lists.length ? 1 : 2);
      }
    } else if (tag === "li") {
      writer.break(1);
      if (!closing) {
        const list = lists.at(-1);
        const indentation = lists.map((_, i) => lists[i - 1]?.tag === "ol" ? "   " : "  ").join("");
        const marker = list?.tag === "ol" ? `${++list.number}. ` : "* ";
        writer.marker(indentation + marker);
      }
    } else if (tag === "dl") {
      if (!closing) writer.break(2);
    } else if (tag === "dt") {
      if (closing) writer.break(1);
    } else if (tag === "dd") {
      if (closing) writer.break(1);
      else writer.marker("    ");
    } else if (tag === "blockquote") {
      writer.break(2);
      if (!closing) writer.quoteDepth++;
      else writer.quoteDepth = Math.max(0, writer.quoteDepth - 1);
    } else if (["code", "kbd", "tt"].includes(tag)) {
      // Inline code keeps its contents literal and its Markdown backticks.
      writer.literal("`");
    } else if (["del", "strike", "s"].includes(tag)) {
      if (closing) writer.closeStrike();
      else writer.literal("~~");
    } else if (tag === "q") {
      writer.literal('"');
    } else if (tag === "abbr" && !closing && node.attribs.title) {
      abbreviations.set(textContent(node, "", spaces), node.attribs.title);
    }
  }

  for (const [label, title] of abbreviations) {
    writer.break(1);
    writer.marker(`  *[${label}]: `);
    writer.text(title);
  }
  return writer.finish();
}
