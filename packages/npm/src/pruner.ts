import {
  hasChildren,
  isTag,
  isText,
  type ChildNode,
  type Document,
  type Element,
  type ParentNode,
} from "domhandler";

const BANNER_TOKEN_RE = /(^|[-_])banner($|[-_])/i;
const RESPONSIVE_HIDDEN_TOKEN_RE = /^hidden-(?:xs|sm|md|lg)$/;
const NAVBAR_TOKEN_RE = /(^|[-_])navbar($|[-_])/i;
const VISIBILITY_CLASSES = new Set(["hidden", "hide", "d-none"]);
const PROVIDER_CLASSES = new Set(["social-links", "skip-link", "ad", "ad-slot"]);
const CONTROL_TAGS = new Set(["form", "input", "select", "textarea", "button"]);
const SEARCH_CONTENT_TAGS = new Set(["ul", "ol", "h1", "h2", "article"]);
const DECORATIVE_IMAGE_TAGS = new Set(["img", "picture", "source"]);
const BREADCRUMB_ID_TAGS = new Set(["nav", "ul", "ol"]);
const RELATED_NAV_TAGS = new Set(["aside", "div", "nav"]);
const COOKIE_TAGS = new Set(["aside", "div", "section"]);
const PRIMARY_NAV_LABELS = new Set(["main", "primary", "primary navigation"]);

// Python str.split()/isspace() also recognize the ASCII information separators.
const CLASS_SEPARATOR = /[\p{White_Space}\u001c-\u001f]+/u;
const HAS_TEXT = /[^\p{White_Space}\u001c-\u001f]/u;
const HAS_NON_PRIVATE_TEXT = /[^\p{White_Space}\u001c-\u001f\uE000-\uF8FF]/u;

// Descendant facts computed from the original tree in one bottom-up pass.
// Each flag represents presence anywhere below the current element.
const Content = {
  control: 1 << 0,
  form: 1 << 1,
  searchContent: 1 << 2,
  nonDecorativeTag: 1 << 3,
  image: 1 << 4,
  meaningfulAlt: 1 << 5,
  text: 1 << 6,
  nonPrivateText: 1 << 7,
} as const;

function shouldPrune(
  node: Element,
  flags: number,
  links: number,
  inMain: boolean,
): boolean {
  const { name, attribs } = node;
  const classes = (attribs.class ?? "").split(CLASS_SEPARATOR).filter(Boolean);
  const values = [attribs.id ?? "", ...classes];
  const role = (attribs.role ?? "").trim().toLowerCase();

  // Navigation uses an exact attribute match in Python; other roles normalize.
  if (
    attribs.role === "navigation" ||
    role === "complementary" ||
    role === "contentinfo" ||
    (!inMain && (role === "menu" || role === "menubar"))
  ) {
    return true;
  }

  if (
    values.some((value) => BANNER_TOKEN_RE.test(value)) &&
    (!inMain || classes.includes("promo-banner"))
  ) {
    return true;
  }

  const schemaBreadcrumb =
    attribs.itemscope !== undefined &&
    (attribs.itemtype ?? "").trim().toLowerCase().includes("schema.org/breadcrumblist");
  if (
    !schemaBreadcrumb &&
    (classes.some((token) => token.toLowerCase().includes("breadcrumb")) ||
      (BREADCRUMB_ID_TAGS.has(name) &&
        (attribs.id ?? "").toLowerCase().includes("breadcrumb")))
  ) {
    return true;
  }

  const responsiveHidden = classes.some((token) => RESPONSIVE_HIDDEN_TOKEN_RE.test(token));
  if (
    attribs.style === undefined &&
    (responsiveHidden ||
      (classes.some((token) => VISIBILITY_CLASSES.has(token)) &&
        !(classes.includes("hidden") && (flags & Content.control))))
  ) {
    return true;
  }

  // Inline styles bypass the general visibility rule, but this narrow
  // decorative image case remains subject to pruning inside main.
  if (
    name === "div" &&
    inMain &&
    (attribs["aria-hidden"] ?? "").trim().toLowerCase() === "true" &&
    responsiveHidden &&
    (flags & Content.image) &&
    !(flags & (Content.text | Content.meaningfulAlt | Content.nonDecorativeTag))
  ) {
    return true;
  }

  if (
    classes.some((token) => PROVIDER_CLASSES.has(token)) ||
    (name === "ul" && classes.includes("et_pb_social_media_follow")) ||
    (classes.includes("share-buttons") && links > 0) ||
    (name === "a" && classes.includes("elementor-social-icon")) ||
    (name === "a" &&
      classes.some((token) => token.toLowerCase().includes("social")) &&
      (flags & Content.text) &&
      !(flags & Content.nonPrivateText))
  ) {
    return true;
  }

  if (
    name === "div" &&
    !inMain &&
    classes.some((token) => NAVBAR_TOKEN_RE.test(token)) &&
    (flags & Content.form) &&
    !(flags & Content.searchContent)
  ) {
    return true;
  }

  if (
    RELATED_NAV_TAGS.has(name) &&
    values.some((value) => value.toLowerCase().includes("related-navigation"))
  ) {
    return true;
  }

  if (
    COOKIE_TAGS.has(name) &&
    values.some((value) => {
      const lowered = value.toLowerCase();
      return lowered === "cookie-notice" || lowered === "cookie_notice";
    })
  ) {
    return true;
  }

  return (
    name === "nav" &&
    values.some((value) => {
      const lowered = value.toLowerCase();
      return lowered === "navbar" || lowered.startsWith("navbar-");
    }) &&
    (links <= 30 || PRIMARY_NAV_LABELS.has((attribs["aria-label"] ?? "").trim().toLowerCase()))
  );
}

interface Frame {
  node: ParentNode;
  childIndex: number;
  inMain: boolean;
  flags: number;
  links: number;
}

/** Remove provider-style boilerplate in place from an htmlparser2 document. */
export function pruneDocument(root: Document): void {
  const candidates = new Set<Element>();
  const stack: Frame[] = [
    { node: root, childIndex: 0, inMain: false, flags: 0, links: 0 },
  ];

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    const child = frame.node.children[frame.childIndex];
    if (child !== undefined) {
      frame.childIndex++;
      if (hasChildren(child)) {
        stack.push({
          node: child,
          childIndex: 0,
          inMain: frame.inMain || (isTag(child) && child.name === "main"),
          flags: 0,
          links: 0,
        });
      } else if (isText(child)) {
        if (HAS_TEXT.test(child.data)) frame.flags |= Content.text;
        if (HAS_NON_PRIVATE_TEXT.test(child.data)) frame.flags |= Content.nonPrivateText;
      }
      continue;
    }

    stack.pop();
    const { node, inMain } = frame;
    let { flags, links } = frame;
    if (isTag(node)) {
      // lxml excludes the document's html element from descendant XPath
      // queries. Fragment elements are still candidates in htmlparser2.
      if (
        !(node.parent === root && node.name === "html") &&
        shouldPrune(node, flags, links, inMain)
      ) {
        candidates.add(node);
      }

      // Add this element's own facts only after testing its descendants.
      if (CONTROL_TAGS.has(node.name)) flags |= Content.control;
      if (node.name === "form") flags |= Content.form;
      if (SEARCH_CONTENT_TAGS.has(node.name)) flags |= Content.searchContent;
      if (!DECORATIVE_IMAGE_TAGS.has(node.name)) flags |= Content.nonDecorativeTag;
      if (node.name === "img") {
        flags |= Content.image;
        if (HAS_TEXT.test(node.attribs.alt ?? "")) flags |= Content.meaningfulAlt;
      }
      if (node.name === "a") links++;
    }

    const parent = stack[stack.length - 1];
    if (parent !== undefined) {
      parent.flags |= flags;
      parent.links += links;
    }
  }

  if (candidates.size === 0) return;

  // Only detach outermost candidates. Compact siblings once per parent to
  // avoid repeated array splicing and preserve parent/prev/next invariants.
  const pending: ParentNode[] = [root];
  while (pending.length > 0) {
    const parent = pending.pop()!;
    let write = 0;
    let previous: ChildNode | null = null;
    let removedBetween = false;

    for (const child of parent.children) {
      if (isTag(child) && candidates.has(child)) {
        child.parent = child.prev = child.next = null;
        removedBetween = true;
        continue;
      }

      // lxml drop_tree() appends the removed element's tail to the preceding
      // text. Keep the same contiguous text when a removal joins text nodes.
      if (removedBetween && previous && isText(previous) && isText(child)) {
        previous.data += child.data;
        child.parent = child.prev = child.next = null;
        continue;
      }

      parent.children[write++] = child;
      child.prev = previous;
      if (previous) previous.next = child;
      previous = child;
      removedBetween = false;
      if (hasChildren(child)) pending.push(child);
    }

    parent.children.length = write;
    if (previous) previous.next = null;
  }
}
