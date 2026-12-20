import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/view-as-ai.js", import.meta.url));
const version = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).version;

async function run(args, input = "", cwd) {
  const child = spawn(process.execPath, [cli, ...args], { cwd });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  child.stdin.on("error", (error) => {
    if (error.code !== "EPIPE") throw error;
  });
  child.stdin.end(input);
  const [code] = await once(child, "close");
  return { code, stdout, stderr };
}

test("CLI stdin defaults to numbered view and accepts a base URL and link aliases", async () => {
  const numbered = await run(["-"], "<h1>Ready</h1><p>Launch</p>");
  assert.equal(numbered.code, 0, numbered.stderr);
  assert.match(numbered.stdout, /View as AI preview; Total lines: 3\nL0: # Ready\nL1: \nL2: Launch\n$/);
  for (const flag of ["--md-links", "--markdown-links"]) {
    const result = await run(["-", "--base-url", "https://example.test/folder/", "--format=json", flag], '<title>Ready</title><a href="next">Next</a>');
    assert.equal(result.code, 0, result.stderr);
    const page = JSON.parse(result.stdout);
    assert.equal(page.url, "https://example.test/folder/");
    assert.equal(page.title, "Ready");
    assert.match(page.text, /\[Next\]\(https:\/\/example\.test\/folder\/next\)/);
    assert.deepEqual(page.urls, { "0": "https://example.test/folder/next" });
  }
});

test("CLI loads an explicit local file and writes UTF-8 output without stdout", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "view-as-ai-cli-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, "page.html"), "<h1>café</h1>");
  for (const flag of ["-o", "--output"]) {
    const result = await run(["./page.html", "--format", "text", flag, "preview.txt"], "", cwd);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(await readFile(join(cwd, "preview.txt"), "utf8"), "# café\n");
  }
  const missing = await run(["./missing.html"], "", cwd);
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /view-as-ai:.*ENOENT/);
});

test("CLI help, version, and argument validation", async () => {
  const help = await run(["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /Bare domains use HTTPS/);
  assert.match(help.stdout, /explicit local path/);
  assert.match(help.stdout, /--md-links/);
  assert.match(help.stdout, /--output/);
  assert.deepEqual(await run(["--version"]), { code: 0, stdout: "view-as-ai " + version + "\n", stderr: "" });

  for (const args of [
    [], ["-", "--format", "xml"], ["-", "--timeout", "0"], ["-", "--timeout=-1"],
    ["-", "--timeout", "NaN"], ["-", "--timeout", "Infinity"], ["-", "--base-url", "https://"],
    ["-", "--base-url", "ftp://example.test"], ["example.test", "--base-url", "https://example.test/"],
    ["-", "--unknown"], ["-", "extra"],
  ]) {
    const result = await run(args);
    assert.equal(result.code, 2, args.join(" "));
    assert.match(result.stderr, /view-as-ai:/);
    assert.equal(result.stdout, "");
  }
  const invalidUrl = await run(["https://example.test:bad/"]);
  assert.equal(invalidUrl.code, 1);
  assert.match(invalidUrl.stderr, /Invalid URL/);
});

test("CLI warns about empty HTML", async () => {
  const empty = await run(["-", "--format", "text"], '<div id="root"></div><script src="app.js"></script>');
  assert.equal(empty.code, 0);
  assert.match(empty.stderr, /JavaScript content is intentionally not executed/);
});

test("CLI uses native HTTP and passes through plain text without HTML warnings", async (t) => {
  const server = createServer((req, res) => {
    if (req.url === "/empty") return res.writeHead(200, { "content-type": "text/plain" }).end();
    if (req.url === "/plain") return res.writeHead(200, { "content-type": "text/plain" }).end("<h1>Literal</h1>\r\n");
    if (req.url === "/error") return res.writeHead(403).end();
    res.writeHead(200, { "content-type": "text/html" }).end("<h1>Remote</h1>");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const host = "127.0.0.1:" + server.address().port;
  assert.deepEqual(await run([host, "--format", "text"]), { code: 0, stdout: "# Remote\n", stderr: "" });
  assert.deepEqual(await run([host + "/plain", "--format", "text"]), { code: 0, stdout: "<h1>Literal</h1>\n", stderr: "" });
  assert.deepEqual(await run([host + "/empty", "--format", "text"]), { code: 0, stdout: "\n", stderr: "" });
  const failure = await run([host + "/error"]);
  assert.equal(failure.code, 1);
  assert.match(failure.stderr, /view-as-ai: HTTP 403/);
});
