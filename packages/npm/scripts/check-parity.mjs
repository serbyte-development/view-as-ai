#!/usr/bin/env node
// Development-only, read-only replay of the fixed Python/native evidence.
// Run from any directory after compiling packages/npm:
//   node packages/npm/scripts/check-parity.mjs [--json] [--verbose] [--strict-archive]
// Set PYTHON to choose a Python interpreter with the project's dependencies.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const pythonSource = String.raw`
import importlib.util
import json
import sys
from collections import Counter
from dataclasses import asdict
from pathlib import Path

root = Path(sys.argv[1])
path = root / "packages/calibration-site/scripts/calibration-score.py"
spec = importlib.util.spec_from_file_location("calibration_score", path)
scorer = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = scorer
spec.loader.exec_module(scorer)

# Reuse the existing scorer's ledger rules and evidence helpers. Each distinct
# origin is parsed only once even when many ledger rows cite the same capture.
captures = {}
skipped = Counter()
unscored = []
for row in scorer.read_ledger_rows():
    if row.status not in scorer.SCORABLE_STATUSES:
        skipped[f"status:{row.status}"] += 1
        continue
    if row.test_id in scorer.TRUNCATION_DEFERRED_IDS:
        skipped["truncation-deferred"] += 1
        continue
    if row.test_id in scorer.LIVE_FETCH_ONLY_IDS:
        skipped["live-fetch-only"] += 1
        continue

    directory = scorer.capture_directory(row)
    if directory is None:
        raise ValueError(f"{row.test_id}: missing capture evidence directory")
    key = directory.name
    if key not in captures:
        metadata = json.loads((directory / "capture.json").read_text("utf-8"))
        for field in ("origin_sha256", "native_sha256"):
            if not isinstance(metadata.get(field), str):
                raise ValueError(f"{key}: missing {field}")
        scorer.validate_capture_hashes(directory, metadata)
        native = (directory / "native.web.txt").read_text("utf-8")
        status = int(metadata.get("http_status") or 0)
        media = str(metadata.get("content_type") or "").split(";", 1)[0].strip().lower()
        capture = {"id": key, "rows": []}
        if 200 <= status < 300 and media == "text/html":
            origin = (directory / "origin.html").read_bytes().decode(
                str(metadata.get("origin_encoding") or "utf-8"), errors="replace"
            )
            page = scorer.process_html(scorer.prune_html(origin), str(metadata["final_url"]))
            capture.update(html=origin, python=asdict(page))
            current = f"{page.title}\n{page.text}"
        else:
            # Parser parity does not exercise HTTP status/content-type policy.
            # Keep the hash-validated capture and row metadata for bypass counts.
            current = None
        captures[key] = (capture, metadata, native, current)

    capture, metadata, native, current = captures[key]
    sentinels = scorer.fixture_sentinels(metadata, row.test_id)
    if not sentinels:
        unscored.append(row.test_id)
        continue
    capture["rows"].append({
        "id": row.test_id,
        "status": row.status,
        "observations": [
            {"sentinel": s, "native": native.count(s), "python": current.count(s)}
            for s in sentinels
        ] if current is not None else [],
    })

# Match tests/test_calibration.py: exact on the first three, whitespace/local
# reference-number tolerance for the others. Use the production pruning path.
goldens = []
for name, url, exact in [
    ("example", "https://example.com/", True),
    ("httpbin", "https://httpbin.org/forms/post", True),
    ("selenium", "https://www.selenium.dev/selenium/web/web-form.html", True),
    ("xhtml", "https://www.selenium.dev/selenium/web/xhtmlTest.html", False),
    ("openai-controls", "https://developers.openai.com/api/docs/bots", False),
    ("book-details", "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html", False),
]:
    directory = root / "tests/fixtures"
    origin = (directory / f"{name}.html").read_text("utf-8")
    native = (directory / f"{name}.web.txt").read_text("utf-8")
    page = scorer.process_html(scorer.prune_html(origin), url)
    goldens.append(dict(id=name, html=origin, native=native, exact=exact, python=asdict(page)))

print(json.dumps({
    "captures": [value[0] for value in captures.values()],
    "unscored": sorted(unscored),
    "skipped": dict(sorted(skipped.items())),
    "goldens": goldens,
}, ensure_ascii=True))
`;

function loadOracle() {
  const venv = join(root, ".venv", ...(process.platform === "win32"
    ? ["Scripts", "python.exe"] : ["bin", "python"]));
  const python = process.env.PYTHON || (existsSync(venv) ? venv : "python3");
  const result = spawnSync(python, ["-B", "-c", pythonSource, root], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      PYTHONPATH: [join(root, "src"), process.env.PYTHONPATH].filter(Boolean).join(delimiter),
      PYTHONIOENCODING: "utf-8",
    },
  });
  if (result.error || result.status !== 0) {
    throw new Error("Python oracle failed (install project Python dependencies or set PYTHON): "
      + (result.error?.message ?? result.stderr.trim() ?? result.status));
  }
  return JSON.parse(result.stdout);
}

function count(text, sentinel) {
  if (!sentinel) throw new Error("Empty sentinel in capture metadata");
  let total = 0;
  let start = 0;
  while ((start = text.indexOf(sentinel, start)) !== -1) {
    total++;
    start += sentinel.length;
  }
  return total;
}

function whitespace(text) {
  return text.replace(/\s+/gu, " ").trim();
}

function normalizeNative(text) {
  return whitespace(text.replace(/【\d+†/gu, "【#†"));
}

// Document-local numbers can differ. Retain the resolved URL at each reference
// location so normalization cannot hide a different link destination or label.
function normalizePage(page) {
  return whitespace(page.text.replace(/【(\d+)†/gu, (_, id) => {
    const url = page.urls[id];
    return "【" + (url === undefined ? "UNRESOLVED:" + id : JSON.stringify(url)) + "†";
  }));
}

function urlSet(page) {
  return [...new Set(Object.values(page.urls))].sort();
}

function excerptDifference(expected, actual) {
  let at = 0;
  while (at < expected.length && at < actual.length && expected[at] === actual[at]) at++;
  const start = Math.max(0, at - 40);
  return {
    offset: at,
    expected: expected.slice(start, at + 100),
    actual: actual.slice(start, at + 100),
  };
}

function comparePages(expected, actual) {
  if (isDeepStrictEqual(expected, actual)) return { kind: "exact" };
  const details = {};
  for (const key of ["title", "url"]) {
    if (expected[key] !== actual[key]) details[key] = { expected: expected[key], actual: actual[key] };
  }
  const expectedUrls = urlSet(expected);
  const actualUrls = urlSet(actual);
  if (!isDeepStrictEqual(expectedUrls, actualUrls)) {
    details.urls = {
      missing: expectedUrls.filter(url => !actualUrls.includes(url)),
      added: actualUrls.filter(url => !expectedUrls.includes(url)),
    };
  }
  const expectedText = normalizePage(expected);
  const actualText = normalizePage(actual);
  if (expectedText !== actualText) details.text = excerptDifference(expectedText, actualText);
  if (Object.keys(details).length) return { kind: "content-or-markup", ...details };
  // Whitespace and reference IDs are the only permitted normalization here.
  return { kind: "layout-or-reference-numbering" };
}

function checkedParse(parseHtml, html, baseUrl) {
  const page = parseHtml(html, { baseUrl });
  if (!page || typeof page.url !== "string" || typeof page.title !== "string"
      || typeof page.text !== "string" || !page.urls || typeof page.urls !== "object"
      || Array.isArray(page.urls) || Object.values(page.urls).some(url => typeof url !== "string")) {
    throw new Error("parseHtml must synchronously return {url, title, text, urls}");
  }
  return page;
}

function replay(oracle, parseHtml) {
  const report = {
    verifiedHtmlMatches: 0,
    bypassedHttpRows: { verified: 0, mismatch: 0 },
    regressions: [],
    knownMismatches: [],
    improvements: [],
    unscored: oracle.unscored,
    skipped: oracle.skipped,
    archive: { exact: 0, layoutOnly: 0, literalOrRejected: 0, differences: [] },
    goldens: { matched: 0, failures: [] },
    parseErrors: [],
  };

  for (const capture of oracle.captures) {
    if (!capture.python) {
      report.archive.literalOrRejected++;
      for (const row of capture.rows) report.bypassedHttpRows[row.status]++;
      continue;
    }
    let text;
    try {
      const page = checkedParse(parseHtml, capture.html, capture.python.url);
      text = page.title + "\n" + page.text;
      const diff = comparePages(capture.python, page);
      if (diff.kind === "exact") report.archive.exact++;
      else if (diff.kind === "layout-or-reference-numbering") report.archive.layoutOnly++;
      else report.archive.differences.push({ capture: capture.id, ...diff });
    } catch (error) {
      report.parseErrors.push({ capture: capture.id, message: String(error) });
      continue;
    }

    for (const row of capture.rows) {
      const observations = row.observations.map(o => ({ ...o, ts: count(text, o.sentinel) }));
      const deviations = observations.filter(o => o.ts !== o.native);
      const record = { id: row.id, capture: capture.id, observations: deviations };
      if (row.status === "verified") {
        if (deviations.length) report.regressions.push(record);
        else report.verifiedHtmlMatches++;
      } else if (!deviations.length) {
        report.improvements.push(record);
      } else {
        // Historical mismatch is allowed only if no sentinel's deviation from
        // native increases versus today's Python implementation.
        const worsened = deviations.filter(o => Math.abs(o.ts - o.native) > Math.abs(o.python - o.native));
        if (worsened.length) report.regressions.push({ ...record, observations: worsened, priorMismatch: true });
        else report.knownMismatches.push(record);
      }
    }
  }

  for (const fixture of oracle.goldens) {
    try {
      const page = checkedParse(parseHtml, fixture.html, fixture.python.url);
      const diff = comparePages(fixture.python, page);
      const normalize = fixture.exact ? text => text.trim() : normalizeNative;
      const expected = normalize(fixture.native);
      const actual = normalize(page.text);
      const nativeMatches = expected === actual;
      const pythonMatches = fixture.exact ? diff.kind === "exact" : diff.kind !== "content-or-markup";
      if (nativeMatches && pythonMatches) report.goldens.matched++;
      else report.goldens.failures.push({
        fixture: fixture.id,
        ...(nativeMatches ? {} : { native: excerptDifference(expected, actual) }),
        ...(pythonMatches ? {} : { python: diff.kind === "layout-or-reference-numbering"
          ? { ...diff, text: excerptDifference(fixture.python.text, page.text) }
          : diff }),
      });
    } catch (error) {
      report.parseErrors.push({ fixture: fixture.id, message: String(error) });
    }
  }
  return report;
}

function printReport(report, verbose) {
  const { archive, goldens } = report;
  const skipped = Object.values(report.skipped).reduce((sum, n) => sum + n, 0);
  console.log("Fixed calibration replay (native sentinel counts)");
  console.log("  TS HTML verified matches: " + report.verifiedHtmlMatches);
  console.log("  verified literal/rejected HTTP rows bypassed: " + report.bypassedHttpRows.verified);
  console.log("  mismatch literal/rejected HTTP rows bypassed: " + report.bypassedHttpRows.mismatch);
  console.log("  regressions: " + report.regressions.length);
  console.log("  known mismatches: " + report.knownMismatches.length);
  console.log("  improvements: " + report.improvements.length);
  console.log("  unscored (no sentinel): " + report.unscored.length);
  console.log("  skipped: " + skipped + " " + JSON.stringify(report.skipped));
  for (const regression of report.regressions) {
    console.log("\nREGRESSION " + regression.id + " (" + regression.capture + ")");
    for (const o of regression.observations) {
      console.log("  " + o.sentinel + ": native=" + o.native + " Python=" + o.python + " TS=" + o.ts);
    }
  }
  for (const mismatch of report.knownMismatches) {
    console.log("  known mismatch: " + mismatch.id);
  }
  for (const improvement of report.improvements) {
    console.log("  improvement: " + improvement.id);
  }
  if (verbose && report.unscored.length) console.log("  unscored IDs: " + report.unscored.join(", "));

  console.log("\nPython vs TS on unique archived HTML origins");
  console.log("  exact: " + archive.exact);
  console.log("  layout/reference numbering only: " + archive.layoutOnly);
  console.log("  content/markup differences (review): " + archive.differences.length);
  console.log("  unique literal/rejected HTTP captures (parser bypassed): " + archive.literalOrRejected);
  for (const diff of archive.differences.slice(0, verbose ? undefined : 12)) {
    console.log("  " + JSON.stringify(diff));
  }
  if (!verbose && archive.differences.length > 12) {
    console.log("  " + (archive.differences.length - 12) + " more; use --verbose or --json");
  }

  console.log("\nGolden fixture parity: " + goldens.matched + " matched, " + goldens.failures.length + " failed");
  for (const failure of goldens.failures) console.log("  GOLDEN REGRESSION " + JSON.stringify(failure));
  for (const error of report.parseErrors) console.log("  PARSE ERROR " + JSON.stringify(error));
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--help")) {
    console.log("Usage: node packages/npm/scripts/check-parity.mjs [--json] [--verbose] [--strict-archive]");
    console.log("Default gate: verified HTML native sentinel counts, no worsened known HTML mismatches, all six golden fixtures, and successful parsing. Literal/rejected HTTP rows are bypassed.");
    console.log("Full archived Python content/markup differences are reported for review; --strict-archive also fails on those differences.");
    return 0;
  }
  for (const arg of args) {
    if (!["--json", "--verbose", "--strict-archive"].includes(arg)) throw new Error("Unknown option: " + arg);
  }
  const dist = new URL("../dist/index.js", import.meta.url);
  if (!existsSync(dist)) throw new Error("Missing packages/npm/dist/index.js; build the native TypeScript package first.");
  const { parseHtml } = await import(dist.href);
  if (typeof parseHtml !== "function") throw new Error("dist/index.js does not export parseHtml.");
  const report = replay(loadOracle(), parseHtml);
  if (args.has("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report, args.has("--verbose"));
  return report.regressions.length || report.goldens.failures.length || report.parseErrors.length
    || (args.has("--strict-archive") && report.archive.differences.length) ? 1 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error("check-parity: " + error.message);
  process.exitCode = 2;
}
