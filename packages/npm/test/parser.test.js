import assert from "node:assert/strict";
import test from "node:test";

import { parseHtml } from "../dist/index.js";

const baseUrl = "https://example.test/docs/page";

function parse(html, options = {}) {
  return parseHtml(html, { baseUrl, ...options });
}

function exact(html, text, urls = {}) {
  const page = parse(html);
  assert.equal(page.text, text);
  assert.deepEqual(page.urls, urls);
}

function contains(text, present, absent = []) {
  for (const word of present) assert.ok(text.includes(word), `Missing ${JSON.stringify(word)} in ${JSON.stringify(text)}`);
  for (const word of absent) assert.ok(!text.includes(word), `Unexpected ${JSON.stringify(word)} in ${JSON.stringify(text)}`);
}

// Synthetic formatter regressions from tests/test_parser.py. These exercise
// the public parser (including pruning) without a Python or corpus dependency.
test("parseHtml is synchronous and returns metadata, text and URL map", () => {
  assert.deepEqual(parse("<title>Preview &amp; test</title><h1>Ready</h1>"), {
    url: baseUrl,
    title: "Preview & test",
    text: "# Ready",
    urls: {},
  });
  assert.equal(parse("<title>Old</title>", { title: "New" }).title, "New");
  assert.equal(parse("<p>Body</p>").title, "example.test");
  assert.equal(parseHtml("<p>Body</p>").text, "Body");
  exact(" \n ", "");
});

test("omitted head and body tags preserve visible content without exposing metadata", () => {
  const head = '<!doctype html><html><head><title>Pricing</title><base href="/plans/">';
  const content = '<h1>Plans</h1><p>Basic, $9/mo</p><a href="compare">Compare</a>';
  const page = parse(head + content + "</html>");
  assert.equal(page.title, "Pricing");
  assert.equal(page.text, "# Plans\n\nBasic, $9/mo\n\n【0†Compare】");
  assert.deepEqual(page.urls, { 0: "https://example.test/plans/compare" });
  assert.deepEqual(page, parse(head + "</head><body>" + content + "</body></html>"));
  exact("<head><title>Pricing</title>Plain text first", "Plain text first");
  exact("<head><noscript>Head fallback</noscript></head><body>Visible</body>", "Visible");
});

test("headings, paragraphs, breaks, blockquotes and rules", () => {
  exact(
    "<h1>Headline</h1><h2>Sub</h2><p>Paragraph<br>Next</p><blockquote>Quote</blockquote><hr><p>End</p>",
    "# Headline\n\n## Sub\n\nParagraph\nNext\n\n> Quote\n\n* * *\n\nEnd",
  );
});

test("nested lists preserve markers, numbering and indentation", () => {
  exact(
    '<ul><li>Alpha</li><li>Beta<ul><li>Nested</li></ul></li></ul><ol start="3"><li>One</li><li>Two</li></ol>',
    "  * Alpha\n  * Beta\n    * Nested\n\n  3. One\n  4. Two",
  );
});

test("relative, repeated, fragment and external references retain document order", () => {
  exact(
    '<a href="../buy">Buy</a><a href="../buy">Again</a>' +
      '<a href="#faq">FAQ</a><a href="https://elsewhere.test/x">More</a>',
    "【0†Buy】 【0†Again】 【1†FAQ】 【2†More†elsewhere.test】",
    { 0: "https://example.test/buy", 1: baseUrl + "#faq", 2: "https://elsewhere.test/x" },
  );
});

test("empty href and missing href preserve their labels", () => {
  exact('<a href="">Current label</a><a>No href label</a>', "Current label No href label");
});

test("base href changes resolution without changing page identity", () => {
  const page = parse('<base href="/assets/"><a href="guide">Guide</a><img src="cover.png" alt="Cover">');
  assert.equal(page.url, baseUrl);
  assert.deepEqual(page.urls, {
    0: "https://example.test/assets/guide",
    1: "https://example.test/assets/cover.png",
  });
  contains(page.text, ["【0†Guide】", "【1†Image: Cover】"]);
});

test("a discarded template cannot set the base URL for visible links", () => {
  const template = '<template><base href="https://unused.test/"></template>';
  const link = '<a href="info">Info</a>';
  exact(template + link, "【0†Info】", { 0: "https://example.test/docs/info" });
  exact(template + '<base href="/live/">' + link, "【0†Info】", { 0: "https://example.test/live/info" });
});

test("invalid and non-HTTP base hrefs fall back to page URL", () => {
  for (const base of ["http://[broken", "javascript:bad"]) {
    exact(`<base href="${base}"><a href="/ok">OK</a>`, "【0†OK】", { 0: "https://example.test/ok" });
  }
});

test("images share reference order and repeated sources; HTTP image-only anchors disappear", () => {
  const page = parse(
    '<a href="/before">Before</a><img src="/cover.png" alt="Cover">' +
      '<a href="/product"><img src="/thumb.png" alt="Product"></a>' +
      '<a href="/after">After</a><img src="/cover.png" alt="Cover again"><img alt="Unavailable">',
  );
  assert.deepEqual(page.urls, {
    0: "https://example.test/before",
    1: "https://example.test/cover.png",
    2: "https://example.test/after",
  });
  contains(page.text, ["【0†Before】 【1†Image: Cover】 【2†After】", "【1†Image: Cover again】", "Image: Unavailable"], ["Product"]);
});

test("image labels, external domains and omission of unlabeled images", () => {
  exact('<img src="https://images.test/cover.png" alt="Cover">', "【0†Image: Cover†images.test】", {
    0: "https://images.test/cover.png",
  });
  exact('<p>Before<img src="/missing-alt.png"><img src="/empty-alt.png" alt="">After</p>', "BeforeAfter");
  exact('<img src="/cover.png" title="Cover title" alt="">', "【0†Image: Cover title】", {
    0: "https://example.test/cover.png",
  });
});

test("controls expose placeholders and visible text without leaking values or ARIA labels", () => {
  const page = parse(
    '<button aria-label="Different">Visible</button><button aria-label="Icon action"></button>' +
      '<div role="button">Custom</div><input type="password" value="secret" placeholder="Password">' +
      '<select aria-label="Plan"><option selected>Pro</option></select><textarea>Notes</textarea>',
  );
  contains(page.text, ["[Button: Visible]", "Custom", "[Input: Password]", "[Select]", "Notes"],
    ["Different", "Icon action", "secret", "Pro", "Plan"]);
  exact("<button>Buy</button>", "[Button: Buy]");
  exact('<input type="hidden" value="SECRET">', "[Input]");
});

test("complex buttons flatten child markup before omitted SVG disappears", () => {
  const page = parse(
    '<p>These are <button type="button" popovertarget="definition">visual hierarchy' +
      '<svg aria-hidden="true"><use href="/icons.svg#info"></use></svg></button>' +
      '<span id="definition" popover="auto" role="note"><strong>Visual hierarchy</strong>' +
      "<span>The arrangement of design elements.</span></span>.</p>",
  );
  contains(page.text, ["visual hierarchy", "Visual hierarchy The arrangement of design elements."], ["[Button:"]);
  assert.deepEqual(page.urls, {});
  exact('<button aria-label="Close dialog"><img src="/close.svg" alt="Close"></button>', "【0†Image: Close】", {
    0: "https://example.test/close.svg",
  });
});

test("linked code retains code markers and neighboring text", () => {
  const page = parse(
    '<p>Call <a href="/fn"><code><span>sleep()</span></code></a>.</p>' +
      '<a href="/guide">Use <code>a_b</code> here</a>',
  );
  contains(page.text, ["【0†`sleep()`】", "【1†Use `a_b` here】"]);
  assert.deepEqual(page.urls, { 0: "https://example.test/fn", 1: "https://example.test/guide" });
});

test("reference labels preserve inline adjacency, comments and authored spaces", () => {
  exact(
    '<a href="/brand"><span aria-label="Different">SERBY<span>T</span>E</span></a>' +
      '<a href="/more">Read<span> more</span></a><a href="/comments">One<!-- split -->word</a>',
    "【0†SERBYTE】 【1†Read more】 【2†Oneword】",
    { 0: "https://example.test/brand", 1: "https://example.test/more", 2: "https://example.test/comments" },
  );
  exact('<a href="/card">Start<div><h2>Title</h2><p>Details</p></div>Tail</a>', "【0†Start Title Details Tail】", {
    0: "https://example.test/card",
  });
});

test("references preserve asymmetric spacing at text boundaries", () => {
  exact('<p>Logo by<a href="/creator">@creator</a></p>', "Logo by【0†@creator】", { 0: "https://example.test/creator" });
  exact('<p><a href="tel:123">Call Now</a><a href="/quote">Get Quote</a></p>', "Call Now【0†Get Quote】", {
    0: "https://example.test/quote",
  });
  exact('<p><a href="/privacy">Privacy Policy </a><span>|</span><a href="/terms">Terms</a></p>',
    "【0†Privacy Policy】 |【1†Terms】", { 0: "https://example.test/privacy", 1: "https://example.test/terms" });
  exact('<p><a href="/learn">Learn React</a><a href="/reference">API Reference</a></p>',
    "【0†Learn React】 【1†API Reference】", { 0: "https://example.test/learn", 1: "https://example.test/reference" });
});

test("nonweb and malformed hrefs preserve text while email images disappear", () => {
  exact('<p>Share <a href="mailto:?subject=Hello"><img src="/email.svg" alt="Email"></a> here.</p>', "Share here.");
  exact('<p><a href="tel:123">123</a><a href="mailto:hi@example.test">hi@example.test</a></p>', "123hi@example.test");
  const page = parse(
    '<a href="javascript:alert(1)">Action</a><a href="mailto:hello@example.test">Email</a>' +
      '<a href="http://[invalid">Malformed</a><a href="https://arxiv.org/abs/123">Paper</a>' +
      '<a href="tel:+12065551212"><img src="/phone.png" alt="Phone"></a>',
  );
  contains(page.text, ["Action", "Email", "Malformed", "Paper", "【1†Image: Phone】"]);
  assert.deepEqual(page.urls, { 0: "https://arxiv.org/abs/123", 1: "https://example.test/phone.png" });
  const plain = parse('<a href="tel:123"><img src="/phone.png">123</a><p><a href="mailto:hello@example.test"><img src="/email.png">hello@example.test</a></p>');
  contains(plain.text, ["123", "hello@example.test"], ["Image"]);
  assert.deepEqual(plain.urls, {});
});

test("textless non-image anchors retain layout content", () => {
  exact('<p>Before<a href="/x"><br></a>After</p>', "Before\nAfter");
});

test("emphasis does not add word boundaries", () => {
  contains(parse("<p>10<em>yr</em></p><div>Lifespan<strong>30–50 yrs</strong></div><p>Real <strong>word</strong> spacing.</p>").text,
    ["10yr", "Lifespan30–50 yrs", "Real word spacing."]);
});

test("iframe references participate in normal URL order", () => {
  exact(
    '<iframe src="https://frames.test/one" title="GTM"></iframe><a href="/next">Next</a>' +
      '<iframe src="/embedded"></iframe><img src="/image.png" alt="Photo">',
    "【0†GTM†frames.test】 【1†Next】 【2†iframe】 【3†Image: Photo】",
    { 0: "https://frames.test/one", 1: "https://example.test/next", 2: "https://example.test/embedded", 3: "https://example.test/image.png" },
  );
});

test("invalid iframe sources retain fallback content", () => {
  for (const source of ["", "javascript:alert(1)", "http://[bad"]) {
    const page = parse(`<p>Before<iframe src="${source}">Fallback</iframe>After</p>`);
    contains(page.text, ["Before", "Fallback", "After"]);
    assert.deepEqual(page.urls, {});
  }
});

test("tables preserve column separators and only synthesize full column headers", () => {
  exact("<table><tr><th>Name</th><th>Price</th></tr><tr><td>Pro</td><td>£5</td></tr></table>",
    "Name | Price\n--- | ---\nPro | £5");
  exact("<table><tr><th>Price</th><td>£5</td></tr></table>", "Price | £5");
});

test("malformed nested table cells retain their information and boundary", () => {
  contains(parse("<table><tr><td>Outer<div><td>Nested</table>").text, ["Outer", "| Nested"]);
});

test("active and non-reading subtrees disappear while adjacent text survives", () => {
  exact("<style>LEAK_STYLE{color:red}</style><script>LEAK_SCRIPT()</script><h1>Visible</h1>", "# Visible");
  exact("<p>before<math><mi>x</mi></math>after</p>", "beforeafter");
  const page = parse(
    "<p>Before</p><template><span>Hidden template content</span></template><p>After</p>" +
      '<vai-dsd><template shadowrootmode="open"><span>Hidden shadow content</span></template></vai-dsd>',
  );
  contains(page.text, ["Before", "After"], ["Hidden template content", "Hidden shadow content"]);
  exact(
    '<p>Before</p><svg xmlns="http://www.w3.org/2000/svg"><title>Chart title</title><desc>Chart description</desc>' +
      '<text x="5" y="15">I love SVG!</text><a href="/svg-link"><text>SVG link</text></a>Fallback SVG text</svg><p>After</p>',
    "Before\n\nAfter",
  );
});

test("active content inside control and anchor labels is omitted", () => {
  for (const tag of ["script", "style"]) {
    exact(`<a href="/buy">Buy<${tag}>HIDDEN</${tag}> now</a><button>Go<${tag}>HIDDEN</${tag}> now</button>`,
      "【0†Buy now】 [Button: Go now]", { 0: "https://example.test/buy" });
  }
});

test("preformatted indentation, inline code and literal Markdown survive", () => {
  exact("<pre><code>a  b\n  c\n</code></pre>", "    a  b\n      c");
  exact("<pre>a<br>b</pre>", "    a\n    b");
  exact("<pre>one<br><br>  two</pre>", "    one\n\n      two");
  contains(parse("<p>Use <code>a_b</code> and [x].</p><p>1. Literal</p>").text, ["`a_b`", "[x]", "1. Literal"]);
  exact("<p>H<sub>2</sub>O x<sup>2</sup> 3<sup>-1</sup></p>", "H_{2}O x^{2} 3^{-1}");
});

test("Unicode, entities, delimiter escaping and malformed XML declarations", () => {
  exact("<p>😀 café 中文 &amp; 【source】 ◼</p>", "😀 café 中文 & 〖source〗 ◾");
  exact("<p>alpha\u200bbeta</p>", "alpha\u200bbeta");
  exact('<?xml version="1.0" encoding="UTF-8"?><html><p>café', "café");
  exact('<a href="/x">A†B</a>', "【0†A‡B】", { 0: "https://example.test/x" });
});

test("decoded HTML entities cannot create or truncate model references", () => {
  const html = '<p>See &#x3010;0†example&#x3011;, <a href="/one">Mark &#12305; Twain</a></p>' +
    '<img src="/cover" alt="&#12304;Art&#12305;">';
  const page = parse(html, { markdownLinks: true });
  assert.equal(page.text, "See 〖0†example〗, [Mark 〗 Twain](https://example.test/one)\n\n" +
    "[Image: 〖Art〗](https://example.test/cover)");
  assert.deepEqual(page.urls, { 0: "https://example.test/one", 1: "https://example.test/cover" });
});

test("markdownLinks converts references and escapes labels and destinations", () => {
  const html = '<a href="/a(b)">[Label]</a><img src="/x.png" alt="Photo"><a href="https://x.test/a">External†label</a>';
  const regular = parse(html);
  const markdown = parse(html, { markdownLinks: true });
  assert.deepEqual(markdown.urls, regular.urls);
  assert.equal(markdown.url, regular.url);
  assert.equal(markdown.title, regular.title);
  assert.equal(markdown.text, "[\\[Label\\]](https://example.test/a\\(b\\)) [Image: Photo](https://example.test/x.png) [External‡label](https://x.test/a)");
  assert.ok(regular.text.includes("【0†[Label]】"));
});

test("pruning preserves ordinary navigation, semantic breadcrumbs and main banners", () => {
  const page = parse(
    '<nav><a href="/kept">Kept nav</a></nav><div role="navigation"><a href="/gone">Gone navigation</a></div>' +
      '<section class="promo-banner"><p>Gone banner</p></section><main><section class="article-banner"><p>Kept main banner</p></section></main>' +
      '<main class="page-banner"><p>Kept primary content</p></main><nav aria-label="Breadcrumb"><a href="/">Home</a> Current</nav>' +
      '<nav id="product-nav"><a href="/buy">Buy</a></nav><main><h1>Current</h1></main>',
  );
  contains(page.text, ["Kept nav", "Kept main banner", "Kept primary content", "Home", "Buy", "# Current"],
    ["Gone navigation", "Gone banner"]);
  assert.ok(!Object.values(page.urls).includes("https://example.test/gone"));
});

test("successive calls keep reference allocation and results independent", () => {
  const pages = Array.from({ length: 20 }, (_, index) => parse(`<h1>${index}</h1><a href="/${index}">Link</a>`));
  for (const [index, page] of pages.entries()) {
    assert.ok(page.text.startsWith(`# ${index}\n`));
    assert.deepEqual(page.urls, { 0: `https://example.test/${index}` });
  }
});

test("batched transformations preserve text and reference order across many siblings", () => {
  const html = [];
  const expected = [];
  const urls = {};
  for (let i = 0; i < 1000; i++) {
    html.push(`<strong>word${i}</strong><a href="/page/${i}">Link</a><img src="/pic/${i}.png" alt="Photo"><input placeholder="Search"><script>discard</script>`);
    expected.push(`word${i}【${i * 2}†Link】 【${i * 2 + 1}†Image: Photo】 [Input: Search]`);
    urls[i * 2] = `https://example.test/page/${i}`;
    urls[i * 2 + 1] = `https://example.test/pic/${i}.png`;
  }
  exact(`<main>${html.join("")}</main>`, expected.join(""), urls);
});
