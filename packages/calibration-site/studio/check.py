"""Validate the studio corpus and its synthetic View as AI baseline.

Run from the repository with uv run python packages/calibration-site/studio/check.py.
The private study manifest and captures must stay outside dist/.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx
from lxml import etree
from lxml import html as lhtml

from view_as_ai import __version__, process_html, prune_html

STUDIO = Path(__file__).resolve().parent
PACKAGE = STUDIO.parent
REPO = PACKAGE.parent.parent
DIST = PACKAGE / "dist"
MANIFEST = STUDIO / "study" / "cases.json"
PAGES = ("/", "/about/", "/contact/")


def compact(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def digest(value: str | bytes) -> str:
    return hashlib.sha256(value.encode() if isinstance(value, str) else value).hexdigest()


def page_file(page: str) -> Path:
    return DIST / page.lstrip("/") / "index.html"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", help="Fetch the deployed origin and require parity with dist")
    parser.add_argument("--capture", type=Path, help="Save verified origin/parser snapshots here")
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text())
    errors: list[str] = []

    def check(condition: bool, message: str) -> None:
        if not condition:
            errors.append(message)

    check(manifest.get("version") == 1, "Manifest version must be 1")
    check(manifest.get("pages") == list(PAGES), "Manifest must declare exactly the three routes")
    raw = {page: page_file(page).read_text() for page in PAGES}
    robots = (DIST / "robots.txt").read_text()
    sitemap = (DIST / "sitemap.xml").read_text()
    fetched: dict[str, dict] = {}

    if args.origin:
        origin = args.origin.rstrip("/")
        parsed_origin = urlsplit(origin)
        check(parsed_origin.scheme in {"http", "https"}, "Origin must be an HTTP(S) URL")
        check(parsed_origin.path in {"", "/"}, "Origin must not contain a path")
        with httpx.Client(follow_redirects=True, timeout=30) as client:
            for route in (*PAGES, "/robots.txt", "/sitemap.xml"):
                response = client.get(origin + route)
                check(response.status_code == 200, f"{route}: HTTP {response.status_code}")
                check(
                    urlsplit(str(response.url)).netloc == parsed_origin.netloc,
                    f"{route}: redirected to another host",
                )
                expected = raw.get(route, robots if route == "/robots.txt" else sitemap)
                check(response.text == expected, f"{route}: deployed body differs from local dist")
                check(
                    "noindex" not in response.headers.get("x-robots-tag", "").lower(),
                    f"{route}: response has X-Robots-Tag noindex",
                )
                fetched[route] = {
                    "url": str(response.url),
                    "status": response.status_code,
                    "headers": dict(response.headers),
                }
                if route in raw:
                    raw[route] = response.text
                elif route == "/robots.txt":
                    robots = response.text
                else:
                    sitemap = response.text

    trees = {page: lhtml.document_fromstring(source) for page, source in raw.items()}
    canonicals: dict[str, str] = {}
    for page, tree in trees.items():
        titles = tree.xpath("//head/title/text()")
        descriptions = tree.xpath("//head/meta[@name='description']/@content")
        canonical = tree.xpath("//head/link[@rel='canonical']/@href")
        check(len(titles) == 1 and bool(titles[0].strip()), f"{page}: missing unique title")
        check(
            len(descriptions) == 1 and bool(descriptions[0].strip()), f"{page}: missing description"
        )
        check(len(canonical) == 1, f"{page}: requires one canonical")
        if len(canonical) == 1:
            canonicals[page] = canonical[0]
        check(
            not any(
                "noindex" in value.lower()
                for value in tree.xpath(
                    "//meta[translate(@name,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz')='robots']/@content"
                )
            ),
            f"{page}: has noindex",
        )
        ids = tree.xpath("//*[@id]/@id")
        check(len(ids) == len(set(ids)), f"{page}: duplicate DOM ids")
        check(
            not re.search(r"CLAUDE_PRUNING|CLAUDE_PRUNE_|VAI_SENTINEL_|kitchen-sink", raw[page]),
            f"{page}: old diagnostic content is deployed",
        )
    if len(canonicals) != len(PAGES):
        for error in errors:
            print(f"FAIL {error}")
        return 1

    canonical_root = urlsplit(canonicals["/"])
    canonical_origin = f"{canonical_root.scheme}://{canonical_root.netloc}"
    check(
        canonical_root.scheme in {"http", "https"} and bool(canonical_root.netloc),
        "Canonical origin must be absolute HTTP(S)",
    )
    for page in PAGES:
        check(
            canonicals[page] == canonical_origin + page, f"{page}: canonical does not match route"
        )
    xml = etree.fromstring(
        sitemap.encode(), etree.XMLParser(resolve_entities=False, no_network=True)
    )
    locations = xml.xpath("//*[local-name()='url']/*[local-name()='loc']/text()")
    check(
        sorted(locations) == sorted(canonicals.values()),
        "Sitemap must contain exactly the three canonical URLs",
    )
    check(
        f"Sitemap: {canonical_origin}/sitemap.xml" in robots,
        "robots.txt lacks canonical sitemap URL",
    )
    robot_rules = RobotFileParser()
    robot_rules.parse(robots.splitlines())
    for agent in ("*", "ChatGPT-User", "OAI-SearchBot", "Googlebot"):
        for page in PAGES:
            check(robot_rules.can_fetch(agent, canonicals[page]), f"{page}: robots blocks {agent}")

    allowed_html = {page_file(page).relative_to(DIST).as_posix() for page in PAGES}
    for path in DIST.rglob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(DIST).as_posix()
        if path.suffix == ".html":
            if relative == "404.html":
                error_page = lhtml.document_fromstring(path.read_text())
                check(
                    any(
                        "noindex" in value.lower()
                        for value in error_page.xpath("//meta[@name='robots']/@content")
                    ),
                    "404.html must be noindex",
                )
            else:
                check(relative in allowed_html, f"Unexpected deployed HTML: {relative}")
        check(
            relative in allowed_html
            or relative in {"404.html", "robots.txt", "sitemap.xml", "favicon.ico"}
            or relative.startswith("assets/"),
            f"Unexpected deployed artifact: {relative}",
        )
        check(
            not any(
                part in {"study", "archive", "archives", "fixtures", "captures"}
                for part in path.parts
            ),
            f"Research material leaked into dist: {relative}",
        )
        check(
            path.suffix not in {".tsx", ".ts", ".py", ".md", ".map", ".json"},
            f"Source or test manifest leaked into dist: {relative}",
        )

    internal_hosts = {canonical_root.netloc}
    if args.origin:
        internal_hosts.add(urlsplit(args.origin).netloc)
    assets: set[Path] = set()

    def check_target(reference: str, base: str, context: str) -> None:
        target = urlsplit(urljoin(base, reference))
        if target.scheme not in {"http", "https"} or target.netloc not in internal_hosts:
            return
        route = unquote(target.path)
        if route.rstrip("/") + "/" in trees:
            route = route.rstrip("/") + "/"
            fragment = unquote(target.fragment)
            if fragment:
                check(
                    bool(
                        trees[route].xpath(
                            "//*[@id=$fragment] | //a[@name=$fragment]", fragment=fragment
                        )
                    ),
                    f"{context}: missing fragment {route}#{fragment}",
                )
            return
        asset = DIST / route.lstrip("/")
        check(asset.is_file(), f"{context}: missing target {route}")
        if asset.is_file():
            assets.add(asset)

    for page, tree in trees.items():
        for element in tree.xpath("//*[@href or @src or @srcset or @poster]"):
            for attr in ("href", "src", "poster"):
                if element.get(attr):
                    check_target(
                        element.get(attr), canonicals[page], f"{page} {element.tag}[{attr}]"
                    )
            for source in element.get("srcset", "").split(","):
                if source.strip():
                    check_target(source.split()[0], canonicals[page], f"{page} srcset")
        nav_destinations = {
            urlsplit(urljoin(canonicals[page], value)).path.rstrip("/") + "/"
            for value in tree.xpath("//a/@href")
            if urlsplit(urljoin(canonicals[page], value)).netloc in internal_hosts
        }
        check(set(PAGES).issubset(nav_destinations), f"{page}: must link to all three pages")
    for asset in list(assets):
        if asset.suffix == ".css":
            for reference in re.findall(r"url\(\s*['\"]?([^)'\"\s]+)", asset.read_text()):
                check_target(
                    reference,
                    canonical_origin + "/" + asset.relative_to(DIST).as_posix(),
                    str(asset.name),
                )
    if args.origin:
        with httpx.Client(follow_redirects=True, timeout=30) as client:
            for asset in sorted(assets):
                route = "/" + asset.relative_to(DIST).as_posix()
                response = client.get(args.origin.rstrip("/") + route)
                check(response.status_code == 200, f"{route}: HTTP {response.status_code}")
                check(
                    response.content == asset.read_bytes(),
                    f"{route}: deployed asset differs from local dist",
                )

    outputs = {
        page: process_html(prune_html(source), canonicals[page]) for page, source in raw.items()
    }
    cases = manifest["cases"]
    by_id = {case["id"]: case for case in cases}
    check(len(by_id) == len(cases), "Manifest contains duplicate case IDs")
    all_source = compact("\n".join(raw.values()))
    nodes: dict[str, etree._Element] = {}
    results: list[dict] = []
    for case in cases:
        case_id, page, phrase = case["id"], case["page"], compact(case["phrase"])
        check(page in PAGES, f"{case_id}: unknown page")
        if page not in PAGES:
            continue
        check(bool(phrase), f"{case_id}: empty phrase")
        check(case["expected"] in {"keep", "omit"}, f"{case_id}: invalid expectation")
        check(case.get("channel", "text") in {"text", "image-url"}, f"{case_id}: invalid channel")
        check(
            all_source.count(phrase) == 1,
            f"{case_id}: phrase occurs {all_source.count(phrase)} times in decoded origin",
        )
        selected = trees[page].xpath(case["xpath"])
        check(len(selected) == 1, f"{case_id}: XPath matched {len(selected)} nodes")
        if len(selected) == 1:
            node = selected[0]
            if isinstance(node, etree._Element):
                nodes[case_id] = node
                source = etree.tostring(node, encoding="unicode", with_tail=False)
            else:
                source = str(node)
            check(phrase in compact(source), f"{case_id}: candidate does not contain phrase")
        result = outputs[page]
        present = (
            urljoin(canonicals[page], case["phrase"]) in result.urls.values()
            if case.get("channel") == "image-url"
            else phrase in compact(result.text)
        )
        expected = case["expected"] == "keep"
        check(
            present == expected,
            f"{case_id}: expected {case['expected']}, observed {'keep' if present else 'omit'}",
        )
        results.append({"id": case_id, "present": present, "expected": case["expected"]})
        node = nodes.get(case_id)
        if node is not None and node.tag == "button" and expected:
            has_children = any(isinstance(child.tag, str) for child in node)
            marker = f"[Button: {phrase}]"
            if has_children:
                check(
                    marker not in compact(result.text),
                    f"{case_id}: complex button gained a button marker",
                )
            elif compact("".join(node.itertext())) == phrase:
                check(marker in compact(result.text), f"{case_id}: plain button marker missing")

    for case in cases:
        control = by_id.get(case["control"])
        check(control is not None, f"{case['id']}: unknown control")
        if control is None:
            continue
        check(
            control["page"] == case["page"]
            and control["expected"] == "keep"
            and control.get("channel", "text") == "text",
            f"{case['id']}: invalid control",
        )
        control_node = nodes.get(control["id"])
        check(
            control_node is not None and control_node.tag == "p",
            f"{case['id']}: control must be an ordinary paragraph",
        )
        if control_node is not None:
            for ancestor in [control_node, *control_node.iterancestors()]:
                check(
                    ancestor.get("hidden") is None
                    and ancestor.get("aria-hidden", "").lower() != "true"
                    and not re.search(
                        r"display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:[; ]|$)",
                        ancestor.get("style", ""),
                    ),
                    f"{case['id']}: control has a hidden ancestor",
                )
        if case["id"] != control["id"] and case["id"] in nodes and control_node is not None:
            check(
                nodes[case["id"]] not in control_node.iterancestors(),
                f"{case['id']}: control is inside candidate",
            )
    for page in PAGES:
        controls = [
            case for case in cases if case["page"] == page and case["control"] == case["id"]
        ]
        check(len(controls) >= 3, f"{page}: requires opening, middle, and end paragraph controls")
        paragraphs = trees[page].xpath("//body//p")
        positions = [
            paragraphs.index(nodes[case["id"]]) / max(1, len(paragraphs) - 1)
            for case in controls
            if case["id"] in nodes and nodes[case["id"]] in paragraphs
        ]
        check(
            bool(positions)
            and min(positions) < 0.3
            and max(positions) > 0.7
            and any(0.25 <= position <= 0.75 for position in positions),
            f"{page}: paragraph controls do not cover the beginning, middle, and end",
        )

    if errors:
        for error in errors:
            print(f"FAIL {error}")
        print(f"{len(errors)} failure(s); no capture written.")
        return 1
    if args.capture:
        destination = args.capture.resolve()
        if destination == DIST or DIST in destination.parents:
            raise ValueError("Captures must be stored outside dist")
        destination.mkdir(parents=True, exist_ok=True)
        receipt: dict = {
            "captured_at": datetime.now(UTC).isoformat(),
            "parser_version": __version__,
            "evidence": "synthetic-current-parser",
            "native": "unknown",
            "search": "unknown",
            "origin": canonical_origin,
            "manifest_sha256": digest(MANIFEST.read_bytes()),
            "parser_sha256": digest((REPO / "src/view_as_ai/parser.py").read_bytes()),
            "pruner_sha256": digest((REPO / "src/view_as_ai/pruner.py").read_bytes()),
            "assets": {
                "/" + asset.relative_to(DIST).as_posix(): digest(asset.read_bytes())
                for asset in sorted(assets)
            },
            "pages": {},
            "cases": results,
        }
        for page in PAGES:
            name = page.strip("/") or "home"
            (destination / f"{name}.origin.html").write_text(raw[page])
            (destination / f"{name}.parser.txt").write_text(outputs[page].text + "\n")
            (destination / f"{name}.urls.json").write_text(
                json.dumps(outputs[page].urls, indent=2) + "\n"
            )
            receipt["pages"][page] = {
                "origin_sha256": digest(raw[page]),
                "parser_sha256": digest(outputs[page].text + "\n"),
                "fetch": fetched.get(page),
            }
        (destination / "manifest.json").write_text(json.dumps(receipt, indent=2) + "\n")
        print(f"Saved verified baseline to {destination}")
    print(
        f"PASS {len(cases)} current-parser cases; three indexable pages; metadata, links, assets, and source isolation."
    )
    print("Native extraction and search retrieval remain unmeasured.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
