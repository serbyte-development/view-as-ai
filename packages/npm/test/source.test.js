import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { viewAsAI } from "../dist/index.js";
import { remoteUrl } from "../dist/source.js";

async function serve(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  return "127.0.0.1:" + server.address().port;
}

test("defaults to HTTPS with HTTP shorthand for local development", () => {
  for (const [source, expected] of [
    ["example.test/path", "https://example.test/path"],
    ["page.html", "https://page.html/"],
    ["http:/example.test/path", "http://example.test/path"],
    ["http:example.test/path", "http://example.test/path"],
    ["HTTPS:example.test/path", "https://example.test/path"],
    ["localhost:3000/path", "http://localhost:3000/path"],
    ["127.0.0.2:3000", "http://127.0.0.2:3000/"],
    ["192.168.0.1", "https://192.168.0.1/"],
    ["http://192.168.0.1", "http://192.168.0.1/"],
    ["[::1]:3000", "http://[::1]:3000/"],
    ["[fc00::1]", "https://[fc00::1]/"],
    ["8.8.8.8", "https://8.8.8.8/"],
    ["127.example.test", "https://127.example.test/"],
    ["https://localhost", "https://localhost/"],
    ["localhost:443", "http://localhost:443/"],
  ]) {
    assert.equal(remoteUrl(source).href, expected, source);
  }
  for (const source of ["/tmp/page.html", "./page.html", "../page.html", "C:\\page.html", ".\\page.html", "\\\\host\\file"]) {
    assert.equal(remoteUrl(source), null, source);
  }
  for (const source of ["https:/", "https//example.test", "ftp://example.test", "file:///tmp/page.html", "example.test:invalid", "https://[broken"]) {
    assert.throws(() => remoteUrl(source), /Invalid URL/, source);
  }
});

test("loads explicit local files with parser options and validates the source", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "view-as-ai-source-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "example.test");
  await writeFile(file, '<title>Original</title><h1>Local</h1><a href="next">Next</a>');
  const result = await viewAsAI(file, { baseUrl: "https://example.test/folder/", title: "Override", markdownLinks: true });
  assert.equal(result.url, "https://example.test/folder/");
  assert.equal(result.title, "Override");
  assert.match(result.text, /# Local/);
  assert.match(result.text, /\[Next\]\(https:\/\/example\.test\/folder\/next\)/);
  assert.deepEqual(result.urls, { "0": "https://example.test/folder/next" });
  assert.equal((await viewAsAI(file)).url, "http://localhost/");
  await assert.rejects(viewAsAI(file, { baseUrl: "ftp://example.test" }), /Invalid URL/);
  await assert.rejects(viewAsAI("example.test", { baseUrl: "https://example.test/" }), /applies only to local/);
  await assert.rejects(viewAsAI(""), /non-empty string/);
  await assert.rejects(viewAsAI("-"), /stdin is only supported by the CLI/);
  await assert.rejects(viewAsAI(file, { timeout: 0 }), /finite positive number/);
  await assert.rejects(viewAsAI(file, { timeout: Infinity }), /finite positive number/);
  await writeFile(file, Buffer.from([0xff]));
  await assert.rejects(viewAsAI(file), /encoded data|UTF-8/i);
});

test("fetches origin HTML, follows redirects, decodes charset and resolves links at the final URL", async (t) => {
  const requests = [];
  const host = await serve(t, (req, res) => {
    requests.push(req.headers);
    if (req.url === "/start") {
      res.writeHead(302, { location: "/folder/final" }).end();
    } else {
      res.writeHead(200, { "content-type": 'Text/HTML; charset="iso-8859-1"' });
      res.end(Buffer.from('<title>Origin</title><h1>café</h1><a href="next">Next</a>', "latin1"));
    }
  });
  const result = await viewAsAI(host + "/start");
  assert.equal(result.url, "http://" + host + "/folder/final");
  assert.equal(result.title, "Origin");
  assert.match(result.text, /# café/);
  assert.deepEqual(result.urls, { "0": "http://" + host + "/folder/next" });
  assert.equal(requests.length, 2);
  assert.match(requests[0]["user-agent"], /^Mozilla\/5\.0/);
  assert.equal(requests[0].accept, "text/html,application/xhtml+xml");
  assert.equal(requests[0]["accept-language"], "en-US,en;q=0.9");
});

test("preserves plain or unlabeled text and rejects unsupported media and status codes", async (t) => {
  const host = await serve(t, (req, res) => {
    if (req.url === "/pdf") return res.writeHead(200, { "content-type": "application/pdf" }).end("ignored");
    if (req.url === "/xhtml") return res.writeHead(200, { "content-type": "application/xhtml+xml" }).end("<p>ignored</p>");
    if (req.url === "/missing") return res.writeHead(404).end();
    if (req.url === "/loop") return res.writeHead(302, { location: "/loop" }).end();
    if (req.url === "/plain") res.setHeader("content-type", "text/plain; charset=unknown-encoding");
    res.end("<h1>café</h1>\r\n\n");
  });
  for (const path of ["/plain", "/unlabeled"]) {
    const result = await viewAsAI(host + path);
    assert.deepEqual(result, {
      url: "http://" + host + path, title: "", text: "<h1>café</h1>", urls: {},
    });
  }
  await assert.rejects(viewAsAI(host + "/pdf"), /Expected HTML or text\/plain; received application\/pdf/);
  await assert.rejects(viewAsAI(host + "/xhtml"), /Expected HTML or text\/plain; received application\/xhtml\+xml/);
  await assert.rejects(viewAsAI(host + "/missing"), /HTTP 404 Not Found/);
  await assert.rejects(viewAsAI(host + "/loop"), /Too many redirects/);
});

test("timeout and caller cancellation cover the response body", async (t) => {
  let received;
  const host = await serve(t, (_req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.write("<h1>");
    received?.();
  });
  await assert.rejects(viewAsAI(host, { timeout: 0.05 }), /Request timed out/);
  const started = new Promise((resolve) => { received = resolve; });
  const controller = new AbortController();
  const pending = viewAsAI(host, { signal: controller.signal });
  await started;
  controller.abort(new Error("Cancelled by caller"));
  await assert.rejects(pending, /Cancelled by caller/);
  await assert.rejects(viewAsAI(host, { signal: controller.signal }), /Cancelled by caller/);
});

test("reports refused connections", async () => {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(viewAsAI("127.0.0.1:" + port), /Connection refused/);
});
