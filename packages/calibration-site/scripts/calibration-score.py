from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path

from view_as_ai import process_html, prune_html

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = PACKAGE_ROOT.parents[1]
RESULTS_PATH = PACKAGE_ROOT / "CALIBRATION_RESULTS.md"

SCORABLE_STATUSES = {"verified", "mismatch"}
TRUNCATION_DEFERRED_IDS = {
    "SIZE-003",
    "SIZE-004",
    "SIZE-006",
    "SIZE-011",
    "HTTP-019",
}
LIVE_FETCH_ONLY_IDS = {"HTTP-007"}
TEST_ID_RE = re.compile(r"^(?:[A-Z][A-Z0-9-]*-\d{3}|SITE-[A-Z-]+)$")


@dataclass(frozen=True)
class LedgerRow:
    test_id: str
    status: str
    evidence: str


@dataclass(frozen=True)
class SentinelObservation:
    sentinel: str
    native_count: int
    current_count: int


@dataclass(frozen=True)
class CaseScore:
    test_id: str
    ledger_status: str
    capture_id: str
    observations: list[SentinelObservation]

    @property
    def matches(self) -> bool:
        return all(
            observation.native_count == observation.current_count
            for observation in self.observations
        )


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_ledger_rows() -> list[LedgerRow]:
    rows: list[LedgerRow] = []
    for line in RESULTS_PATH.read_text("utf-8").splitlines():
        if not line.startswith("| "):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) < 9 or not TEST_ID_RE.fullmatch(cells[0]):
            continue
        rows.append(LedgerRow(test_id=cells[0], status=cells[1], evidence=cells[6]))
    return rows


def capture_directory(row: LedgerRow) -> Path | None:
    if not row.evidence.startswith("captures/"):
        return None
    path = PACKAGE_ROOT / row.evidence.rstrip("/")
    return path if path.is_dir() else None


def fixture_sentinels(metadata: dict[str, object], test_id: str) -> list[str]:
    sentinels: list[str] = []
    for definition in metadata.get("fixture_definitions", []):
        if not isinstance(definition, dict) or test_id not in definition.get("testIds", []):
            continue
        primary = definition.get("sentinels", {}).get(test_id)
        if isinstance(primary, str):
            sentinels.append(primary)
        groups = definition.get("sentinelGroups", {})
        if isinstance(groups, dict):
            for values in groups.values():
                if isinstance(values, list):
                    sentinels.extend(value for value in values if isinstance(value, str))
    return list(dict.fromkeys(sentinels))


def validate_capture_hashes(directory: Path, metadata: dict[str, object]) -> None:
    origin_path = directory / "origin.html"
    native_path = directory / "native.web.txt"
    if not origin_path.exists() or not native_path.exists():
        raise ValueError(f"{directory.name}: missing origin.html or native.web.txt")

    origin_hash = metadata.get("origin_sha256")
    native_hash = metadata.get("native_sha256")
    if isinstance(origin_hash, str) and sha256(origin_path.read_bytes()) != origin_hash:
        raise ValueError(f"{directory.name}: origin.html hash mismatch")
    if isinstance(native_hash, str) and sha256(native_path.read_bytes()) != native_hash:
        raise ValueError(f"{directory.name}: native.web.txt hash mismatch")


def render_current(directory: Path, metadata: dict[str, object]) -> str:
    status = int(metadata.get("http_status") or 0)
    content_type = str(metadata.get("content_type") or "")
    media_type = content_type.split(";", 1)[0].strip().lower()
    encoding = str(metadata.get("origin_encoding") or "utf-8")
    origin = (directory / "origin.html").read_bytes().decode(encoding, errors="replace")

    if not 200 <= status < 300:
        return ""
    if media_type in {"", "text/plain"}:
        return origin.rstrip("\r\n")
    if media_type != "text/html":
        return ""

    page = process_html(prune_html(origin), str(metadata["final_url"]))
    return f"{page.title}\n{page.text}"


def score_case(row: LedgerRow, directory: Path) -> CaseScore | None:
    metadata_path = directory / "capture.json"
    if not metadata_path.exists():
        raise ValueError(f"{directory.name}: missing capture.json")
    metadata = json.loads(metadata_path.read_text("utf-8"))
    validate_capture_hashes(directory, metadata)

    sentinels = fixture_sentinels(metadata, row.test_id)
    if not sentinels:
        return None

    native = (directory / "native.web.txt").read_text("utf-8")
    current = render_current(directory, metadata)
    observations = [
        SentinelObservation(
            sentinel=sentinel,
            native_count=native.count(sentinel),
            current_count=current.count(sentinel),
        )
        for sentinel in sentinels
    ]
    return CaseScore(
        test_id=row.test_id,
        ledger_status=row.status,
        capture_id=directory.name,
        observations=observations,
    )


def build_report() -> dict[str, object]:
    matched: list[CaseScore] = []
    regressions: list[CaseScore] = []
    known_mismatches: list[CaseScore] = []
    improvements: list[CaseScore] = []
    unscored: list[str] = []
    skipped: Counter[str] = Counter()

    for row in read_ledger_rows():
        if row.status not in SCORABLE_STATUSES:
            skipped[f"status:{row.status}"] += 1
            continue
        if row.test_id in TRUNCATION_DEFERRED_IDS:
            skipped["truncation-deferred"] += 1
            continue
        if row.test_id in LIVE_FETCH_ONLY_IDS:
            skipped["live-fetch-only"] += 1
            continue

        directory = capture_directory(row)
        if directory is None:
            raise ValueError(f"{row.test_id}: missing capture evidence directory")
        score = score_case(row, directory)
        if score is None:
            unscored.append(row.test_id)
            continue

        if row.status == "verified":
            (matched if score.matches else regressions).append(score)
        elif score.matches:
            improvements.append(score)
        else:
            known_mismatches.append(score)

    return {
        "matched": matched,
        "regressions": regressions,
        "known_mismatches": known_mismatches,
        "improvements": improvements,
        "unscored": sorted(unscored),
        "skipped": dict(sorted(skipped.items())),
    }


def json_report(report: dict[str, object]) -> dict[str, object]:
    return {
        "matched": len(report["matched"]),
        "regressions": [asdict(score) for score in report["regressions"]],
        "known_mismatches": [asdict(score) for score in report["known_mismatches"]],
        "improvements": [asdict(score) for score in report["improvements"]],
        "unscored": report["unscored"],
        "skipped": report["skipped"],
    }


def print_text_report(report: dict[str, object], verbose: bool) -> None:
    matched = report["matched"]
    regressions = report["regressions"]
    known_mismatches = report["known_mismatches"]
    improvements = report["improvements"]
    unscored = report["unscored"]
    skipped = report["skipped"]

    print("Calibration behavioral score")
    print(f"  matched: {len(matched)}")
    print(f"  regressions: {len(regressions)}")
    print(f"  known mismatches: {len(known_mismatches)}")
    print(f"  improvements: {len(improvements)}")
    print(f"  unscored (no sentinel): {len(unscored)}")
    print(f"  skipped: {sum(skipped.values())}")
    for reason, count in skipped.items():
        print(f"    {reason}: {count}")

    if regressions:
        print("\nRegressions:")
        for score in regressions:
            print(f"  {score.test_id} ({score.capture_id})")
            for observation in score.observations:
                if observation.native_count != observation.current_count:
                    print(
                        "    "
                        f"{observation.sentinel}: native={observation.native_count} "
                        f"current={observation.current_count}"
                    )

    if improvements:
        print("\nLedger mismatches now matching:")
        for score in improvements:
            print(f"  {score.test_id} ({score.capture_id})")

    if verbose and unscored:
        print("\nUnscored verified cases:")
        for test_id in unscored:
            print(f"  {test_id}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Replay fixed calibration origins and compare native/current sentinel behavior."
    )
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    parser.add_argument("--verbose", action="store_true", help="list unscored cases")
    args = parser.parse_args()

    try:
        report = build_report()
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"calibration-score: {exc}")
        return 2

    if args.json:
        print(json.dumps(json_report(report), ensure_ascii=False, indent=2))
    else:
        print_text_report(report, args.verbose)

    return 1 if report["regressions"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
