#!/usr/bin/env python3
"""Regenerate packages/db/data/nces/nces-directory.json.gz
from the federal sources (GEN-ED Curriculum Alignment; consumed by
scripts/seed-nces-districts.mjs and, as the in-process runtime fallback,
by services/identity-svc/src/services/nces-bundled-dataset.ts).

Sources (free, no credentials):
  * NCES CCD LEA directory (name/city/state/type per LEAID):
      https://nces.ed.gov/ccd/data/zip/ccd_lea_029_2324_w_1a_073124.csv.zip
    (update CCD_URL when NCES publishes the next school year's file —
     https://nces.ed.gov/ccd/files.asp)
  * NCES EDGE GRF relationship files (LEA ↔ ZCTA5 land-area overlap):
      https://nces.ed.gov/programs/edge/data/GRF24.zip
    (https://nces.ed.gov/programs/edge/geographic/relationshipfiles)

Weight semantics: for each ZIP (ZCTA5), weight(district) = the district's
share of the ZIP's total overlapped land area — an area-weighted dominance
signal (NOT population-weighted; EDGE does not publish population weights in
the GRF). The seeder marks the highest-weight district per ZIP `dominant`.

Requires: python3 + openpyxl (`pip install openpyxl`).
Usage:    python3 scripts/fetch-nces-data.py [--workdir DIR]
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import sys
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

CCD_URL = "https://nces.ed.gov/ccd/data/zip/ccd_lea_029_2324_w_1a_073124.zip"
CCD_CSV = "ccd_lea_029_2324_w_1a_073124.csv"
GRF_URL = "https://nces.ed.gov/programs/edge/data/GRF24.zip"
GRF_XLSX = "GRF24/grf24_lea_zcta5ce20.xlsx"

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = REPO_ROOT / "packages/db/data/nces/nces-directory.json.gz"

# State FIPS → USPS for GRF-only boundary entities absent from the CCD file.
FIPS_STATE = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO",
    "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI",
    "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
    "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
    "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
    "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
    "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
    "54": "WV", "55": "WI", "56": "WY", "60": "AS", "66": "GU", "69": "MP",
    "72": "PR", "78": "VI",
}


def fetch(url: str, dest: Path) -> Path:
    if dest.exists():
        print(f"  using cached {dest.name}")
        return dest
    print(f"  downloading {url} …")
    with urllib.request.urlopen(url, timeout=300) as resp:  # noqa: S310 — pinned https URLs above
        dest.write_bytes(resp.read())
    return dest


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--workdir", default="/tmp/nces-fetch")
    args = ap.parse_args()
    work = Path(args.workdir)
    work.mkdir(parents=True, exist_ok=True)

    try:
        import openpyxl
    except ImportError:
        print("openpyxl is required: pip install openpyxl", file=sys.stderr)
        return 1

    ccd_zip = fetch(CCD_URL, work / "ccd_lea.zip")
    grf_zip = fetch(GRF_URL, work / "GRF24.zip")

    # --- CCD directory: authoritative name/city/state/type per LEAID -------
    districts: dict[str, dict] = {}
    with zipfile.ZipFile(ccd_zip) as zf, zf.open(CCD_CSV) as f:
        reader = csv.DictReader(io.TextIOWrapper(f, encoding="latin-1"))
        for row in reader:
            leaid = row["LEAID"].strip()
            if not (leaid.isdigit() and len(leaid) == 7):
                continue
            districts[leaid] = {
                "n": row["LEA_NAME"].strip()[:255],
                "s": row["LSTATE"].strip()[:2].upper(),
                "c": (row["LCITY"].strip().title()[:100] or None),
                "t": (row["LEA_TYPE"].strip()[:8] or None),
            }
    print(f"  CCD districts: {len(districts)}")

    # --- EDGE GRF: LEA↔ZCTA land-area overlaps ------------------------------
    with zipfile.ZipFile(grf_zip) as zf:
        zf.extract(GRF_XLSX, work)
    wb = openpyxl.load_workbook(work / GRF_XLSX, read_only=True)
    rows = wb.active.iter_rows(values_only=True)
    next(rows)  # header: LEAID, NAME_LEA24, ZCTA5CE20, COUNT, LANDAREA, WATERAREA
    pairs: dict[str, dict[str, float]] = defaultdict(dict)
    grf_names: dict[str, str] = {}
    for leaid_v, name, zcta, _count, land, _water in rows:
        leaid = str(leaid_v).zfill(7)
        z = str(zcta).zfill(5)
        if z == "00000":  # area outside any ZCTA
            continue
        area = float(land or 0) or 1e-6
        pairs[z][leaid] = pairs[z].get(leaid, 0.0) + area
        grf_names[leaid] = str(name)[:255]

    added = 0
    for leaid, name in grf_names.items():
        if leaid not in districts:
            districts[leaid] = {
                "n": name,
                "s": FIPS_STATE.get(leaid[:2], ""),
                "c": None,
                "t": None,
            }
            added += 1
    print(f"  zips: {len(pairs)}; GRF-only districts added: {added}")

    zip_rows: list[list] = []
    for z, leas in pairs.items():
        total = sum(leas.values())
        for leaid, area in leas.items():
            zip_rows.append([z, leaid, round(area / total, 4)])
    zip_rows.sort()

    out = {
        "source": (
            "NCES Common Core of Data LEA directory 2023-24 (ccd_lea_029_2324_w_1a) "
            "+ NCES EDGE GRF24 LEA-to-ZCTA5CE20 relationship table (land-area "
            "overlap). Weight = land-area share of the ZCTA covered by the LEA "
            "(area-weighted, not population-weighted)."
        ),
        "fetchedWith": "scripts/fetch-nces-data.py",
        "ccdFile": CCD_CSV,
        "grfFile": GRF_XLSX,
        "districts": dict(sorted(districts.items())),
        "zipOverlaps": zip_rows,
    }
    raw = json.dumps(out, separators=(",", ":"), ensure_ascii=False).encode()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT_PATH, "wb", compresslevel=9) as f:
        f.write(raw)
    print(
        f"  wrote {OUT_PATH} — {len(districts)} districts, {len(zip_rows)} zip "
        f"overlaps, {OUT_PATH.stat().st_size / 1e6:.2f} MB gz"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
