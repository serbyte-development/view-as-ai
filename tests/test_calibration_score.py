import hashlib
import importlib.util
import json
import sys
from pathlib import Path

import pytest

SCRIPT = (
    Path(__file__).resolve().parents[1]
    / "packages"
    / "calibration-site"
    / "scripts"
    / "calibration-score.py"
)
SPEC = importlib.util.spec_from_file_location("calibration_score_script", SCRIPT)
assert SPEC is not None and SPEC.loader is not None
calibration_score = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = calibration_score
SPEC.loader.exec_module(calibration_score)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def test_score_case_deduplicates_sentinels_and_counts_title_and_body(tmp_path):
    origin = b"<title>TITLE_SENTINEL</title><p>BODY_SENTINEL</p>"
    native = b"TITLE_SENTINEL\nBODY_SENTINEL\nBODY_SENTINEL\n"
    (tmp_path / "origin.html").write_bytes(origin)
    (tmp_path / "native.web.txt").write_bytes(native)

    metadata = {
        "http_status": 200,
        "content_type": "text/html; charset=utf-8",
        "origin_encoding": "utf-8",
        "origin_sha256": _sha256(origin),
        "native_sha256": _sha256(native),
        "final_url": "https://example.test/",
        "fixture_definitions": [
            {
                "testIds": ["CASE-001"],
                "sentinels": {"CASE-001": "TITLE_SENTINEL"},
                "sentinelGroups": {
                    "all": ["TITLE_SENTINEL", "BODY_SENTINEL"],
                },
            }
        ],
    }
    (tmp_path / "capture.json").write_text(json.dumps(metadata), encoding="utf-8")

    row = calibration_score.LedgerRow(
        test_id="CASE-001",
        status="verified",
        evidence="captures/example/",
    )
    score = calibration_score.score_case(row, tmp_path)

    assert score is not None
    assert [observation.sentinel for observation in score.observations] == [
        "TITLE_SENTINEL",
        "BODY_SENTINEL",
    ]
    assert score.observations[0].native_count == score.observations[0].current_count == 1
    assert score.observations[1].native_count == 2
    assert score.observations[1].current_count == 1
    assert not score.matches


def test_score_case_rejects_modified_native_evidence(tmp_path):
    origin = b"<p>SENTINEL</p>"
    native = b"SENTINEL\n"
    (tmp_path / "origin.html").write_bytes(origin)
    (tmp_path / "native.web.txt").write_bytes(b"modified\n")

    metadata = {
        "http_status": 200,
        "content_type": "text/html",
        "origin_encoding": "utf-8",
        "origin_sha256": _sha256(origin),
        "native_sha256": _sha256(native),
        "final_url": "https://example.test/",
        "fixture_definitions": [
            {
                "testIds": ["CASE-001"],
                "sentinels": {"CASE-001": "SENTINEL"},
                "sentinelGroups": {},
            }
        ],
    }
    (tmp_path / "capture.json").write_text(json.dumps(metadata), encoding="utf-8")

    row = calibration_score.LedgerRow(
        test_id="CASE-001",
        status="verified",
        evidence="captures/example/",
    )
    with pytest.raises(ValueError, match="native.web.txt hash mismatch"):
        calibration_score.score_case(row, tmp_path)
