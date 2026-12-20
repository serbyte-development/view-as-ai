import assert from "node:assert/strict";
import test from "node:test";
import { DomUtils, parseDocument } from "htmlparser2";
import { pruneDocument } from "../dist/pruner.js";

function prune(html) {
  const root = parseDocument(html);
  pruneDocument(root);
  return root;
}

function assertText(html, expected) {
  assert.equal(DomUtils.textContent(prune(html)), expected);
}

test("prunes exact navigation and normalized popup, sidebar and footer roles", () => {
  assertText(
    '<nav>Docs</nav><div role="navigation">Drop</div>' +
      '<nav role="Navigation">Case</nav><div role=" navigation ">Space</div>' +
      '<ul role=" MENU ">Drop</ul><div role="menubar">Drop</div>' +
      '<aside role=" Complementary ">Drop</aside><footer role="CONTENTINFO">Drop</footer>' +
      '<main><ul role="menu">Main menu</ul><div role="navigation">Drop</div></main>',
    "DocsCaseSpaceMain menu",
  );
});

test("prunes banner tokens with the main-content exception", () => {
  assertText(
    '<header class="banner">Drop</header><div id="SITE_BANNER">Drop</div>' +
      '<header role="banner">Role</header><div class="bannerish">Near</div>' +
      '<main class="page-banner">Main<section class="hero-banner">Hero</section>' +
      '<section class="promo-banner">Drop</section>' +
      '<section class="PROMO-BANNER">Case</section></main>',
    "RoleNearMainHeroCase",
  );
});

test("prunes breadcrumb class and selected IDs while preserving schema microdata", () => {
  assertText(
    '<div class="site-Breadcrumbs">Drop</div><ol id="my-breadcrumb">Drop</ol>' +
      '<div id="breadcrumb">Plain ID</div><nav aria-label="Breadcrumb">ARIA</nav>' +
      '<nav class="breadcrumb" id="breadcrumb" itemscope itemtype="https://schema.org/BreadcrumbList">Schema</nav>' +
      '<nav class="breadcrumb" itemtype="https://schema.org/BreadcrumbList">Drop</nav>',
    "Plain IDARIASchema",
  );
});

test("responsive hidden classes apply across element types", () => {
  for (const tag of [
    "div", "span", "a", "nav", "section", "p", "button", "form",
    "header", "footer", "aside", "main", "ul", "li",
  ]) {
    assertText(`<${tag} class="hidden-md">Drop</${tag}>`, "");
  }
  for (const token of ["hidden-xs", "hidden-sm", "hidden-lg", "hidden", "hide", "d-none"]) {
    assertText(`<div class="${token}">Drop</div>`, "");
  }
});

test("retains near-match visibility classes and explicit style attributes", () => {
  for (const token of [
    "d-sm-none", "d-md-none", "d-lg-none", "Hidden-MD", "hidden_md",
    "hiddenmd", "hidden-md-x", "x-hidden-md", "foo-hidden-md-bar", "sm:hidden", "xl:hidden",
  ]) {
    assertText(`<div class="${token}">Keep</div>`, "Keep");
  }
  for (const token of ["hidden", "hide", "d-none", "hidden-md"]) {
    for (const style of ["", "display:block", "display:none"]) {
      assertText(`<div class="${token}" style="${style}">Keep</div>`, "Keep");
    }
  }
  assertText('<div hidden>Keep</div><div aria-hidden="true">Keep</div>', "KeepKeep");
});

test("preserves exact hidden control wrappers based on original descendants", () => {
  for (const control of ["form", "input", "select", "textarea", "button"]) {
    const markup = control === "input" ? "<input>" : `<${control}></${control}>`;
    assertText(`<div class="hidden">Keep${markup}</div>`, "Keep");
    assertText(`<div class="hide">Drop${markup}</div>`, "");
    assertText(`<div class="hidden hidden-sm">Drop${markup}</div>`, "");
  }
  assertText('<div class="hidden d-none">Keep<button class="hidden-md">Drop</button></div>', "Keep");
  assertText('<form class="hidden">Drop</form>', "");
});

test("prunes styled hidden decorative image wrappers only inside main", () => {
  const wrapper = (id, contents) =>
    `<div id="${id}" aria-hidden=" TRUE " class="hidden-md" style="">${contents}</div>`;
  const root = prune(
    wrapper("outside", '<img alt="">') +
      "<main>" +
      wrapper("decorative", '<picture><source><img alt=" "></picture><!--comment-->') +
      wrapper("missing-alt", "<img>") +
      wrapper("meaningful", '<img alt="Meaningful">') +
      wrapper("with-text", "<img>Visible") +
      wrapper("with-element", "<span><img></span>") +
      wrapper("no-image", "<picture><source></picture>") +
      "</main>",
  );
  for (const id of ["decorative", "missing-alt"]) {
    assert.equal(DomUtils.getElementById(id, root.children), null, id);
  }
  for (const id of ["outside", "meaningful", "with-text", "with-element", "no-image"]) {
    assert.ok(DomUtils.getElementById(id, root.children), id);
  }
});

test("prunes exact provider and framework social classes", () => {
  for (const token of ["social-links", "skip-link", "ad", "ad-slot"]) {
    assertText(`<div class="${token}" style="">Drop</div>`, "");
  }
  assertText(
    '<ul class="et_pb_social_media_follow"><li>Drop</li></ul>' +
      '<div class="et_pb_social_media_follow">Keep</div>' +
      '<div class="share-buttons"><a class="hidden-md">Drop</a>Drop</div>' +
      '<div class="share-buttons">Keep</div>' +
      '<a class="elementor-social-icon">Drop</a><div class="elementor-social-icon">Keep</div>' +
      '<div class="advertisement">Keep</div>',
    "KeepKeepKeepKeep",
  );
});

test("only prunes private-use-only social anchor text", () => {
  assertText(
    '<a class="MySocialLink"><span>&#xe000;</span> &#xf8ff;</a>' +
      '<a class="social"> &#xe000; Text</a>' +
      '<a class="social">&#xf0000;</a><a class="icon">&#xe000;</a>',
    " \ue000 Text\u{f0000}\ue000",
  );
});

test("prunes search-only navbar divs outside main", () => {
  assertText(
    '<div class="header-navbar"><form>Drop</form></div>' +
      '<div class="navbar"><form>Keep</form><ul><li>Links</li></ul></div>' +
      '<div class="navbar"><form>Keep</form><h2>Heading</h2></div>' +
      '<div id="navbar"><form>Keep</form></div>' +
      '<main><div class="navbar"><form>Keep</form></div></main>',
    "KeepLinksKeepHeadingKeepKeep",
  );
});

test("prunes bounded and labeled navbars while preserving large unlabeled navigation", () => {
  const links = (count) => '<a>Link</a>'.repeat(count);
  assertText('<nav class="navbar">' + links(30) + "</nav>", "");
  assertText('<nav id="NAVBAR-primary">' + links(31) + "</nav>", "Link".repeat(31));
  for (const label of ["Main", " PRIMARY ", "Primary Navigation"]) {
    assertText(`<nav class="navbar" aria-label="${label}">${links(31)}</nav>`, "");
  }
  assertText(
    '<nav class="navbar">' + links(30) + '<a class="hidden-md">Drop</a></nav>',
    "Link".repeat(30),
  );
  assertText('<nav class="site-navbar">Keep</nav><nav>Docs</nav>', "KeepDocs");
});

test("prunes related navigation and exact cookie notices on supported tags", () => {
  assertText(
    '<main><div class="gem-c-related-navigation">Drop</div></main>' +
      '<aside id="RELATED-NAVIGATION">Drop</aside><p class="related-navigation">Keep</p>' +
      '<aside class="contextual-sidebar">Keep</aside><div class="contextual-footer">Keep</div>' +
      '<div id="COOKIE_NOTICE">Drop</div><section class="cookie-notice">Drop</section>' +
      '<aside class="cookie_notice">Drop</aside><p class="cookie-notice">Keep</p>' +
      '<div class="my-cookie-notice">Keep</div>',
    "KeepKeepKeepKeepKeep",
  );
});

test("retains ordinary preference, utility navigation and carousel classes", () => {
  const classes = [
    "color-theme", "language-switcher", "gravity-theme", "site-utility-nav",
    "hds-secondary-navigation-menu-items", "slick-cloned", "swiper-slide-duplicate",
  ];
  assertText(classes.map((token) => `<div class="${token}">Keep</div>`).join(""), "Keep".repeat(classes.length));
});

test("preserves root HTML and fragment content", () => {
  assertText('<html class="hidden"><body>Keep</body></html>', "Keep");
  assertText('<div class="hidden">Drop</div>Keep', "Keep");
  assertText("", "");
});

test("detaches outermost candidates and joins adjacent text without adding spaces", () => {
  const root = parseDocument('<p>before<span class="hidden"><i class="ad">Drop</i></span><span class="ad">Drop</span>after<b>bold</b>tail</p>');
  const paragraph = root.children[0];
  const removed = paragraph.children[1];
  const nested = removed.children[0];

  pruneDocument(root);

  assert.equal(DomUtils.textContent(root), "beforeafterboldtail");
  const [text, bold, tail] = paragraph.children;
  assert.equal(paragraph.children.length, 3);
  assert.equal(text.data, "beforeafter");
  assert.equal(text.prev, null);
  assert.equal(text.next, bold);
  assert.equal(bold.prev, text);
  assert.equal(bold.next, tail);
  assert.equal(tail.prev, bold);
  assert.equal(tail.next, null);
  for (const child of paragraph.children) assert.equal(child.parent, paragraph);
  assert.equal(removed.parent, null);
  assert.equal(removed.prev, null);
  assert.equal(removed.next, null);
  assert.equal(nested.parent, removed);
});

test("handles deeply nested HTML without recursive traversal", () => {
  const depth = 15000;
  const root = prune('<div class="hidden">'.repeat(depth) + '<button>Keep</button><span class="ad">Drop</span>' + "</div>".repeat(depth));
  let node = root;
  for (let i = 0; i < depth; i++) {
    assert.equal(node.children.length, 1);
    node = node.children[0];
    assert.equal(node.name, "div");
  }
  assert.equal(node.children.length, 1);
  assert.equal(node.children[0].name, "button");
});
