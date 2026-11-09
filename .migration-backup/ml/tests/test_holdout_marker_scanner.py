"""Private holdout answers never appear in Git (CC-22).

Every stored holdout item and answer carries a marker; this scanner walks
the committed evaluation registry, the eval assets and the docs tree and
FAILS if any file carries one. The positive control proves the scanner
can see a planted marker.
"""

from __future__ import annotations

from pathlib import Path

from aivo_ml.evals.holdouts import HOLDOUT_MARKERS, holdout_marker_hits, scan_paths_for_markers

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
SCANNED = (
    REPO_ROOT / "ml" / "evals",
    REPO_ROOT / "docs",
    REPO_ROOT / "ml" / "artifacts",
    REPO_ROOT / "ml" / "datasets",
    REPO_ROOT / "ml" / "scripts",
    REPO_ROOT / "packages" / "aivo-intelligence-contracts" / "src",
    REPO_ROOT / "packages" / "db" / "drizzle",
    REPO_ROOT / "apps" / "platform-admin" / "src" / "app" / "platform" / "intel" / "evals",
)


def test_no_holdout_marker_anywhere_in_git_tracked_evaluation_or_docs_trees():
    hits = scan_paths_for_markers(SCANNED)
    assert hits == [], "private holdout content leaked into Git: " + "; ".join(hits[:10])


def test_scanner_detects_a_planted_marker(tmp_path):
    marker = HOLDOUT_MARKERS[1][:4] + HOLDOUT_MARKERS[1][4:]  # built, never a literal here
    clean = tmp_path / "clean.md"
    clean.write_text("nothing to see\n", encoding="utf-8")
    planted = tmp_path / "nested" / "leak.json"
    planted.parent.mkdir()
    planted.write_text('{"note": "' + marker + ' 42"}\n', encoding="utf-8")
    hits = scan_paths_for_markers([tmp_path])
    assert hits == [f"{planted.as_posix()}:1:{marker}"]
    assert holdout_marker_hits("prefix " + HOLDOUT_MARKERS[0] + " suffix") == [HOLDOUT_MARKERS[0]]
    assert holdout_marker_hits("no marker") == []
    # Binary and unreadable files are skipped, never crash the scan.
    (tmp_path / "blob.bin").write_bytes(b"\xff\xfe\x00" + marker.encode("utf-16"))
    assert all(h.endswith(marker) for h in scan_paths_for_markers([tmp_path]))
