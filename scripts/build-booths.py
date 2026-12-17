#!/usr/bin/env python3
"""Add the polling-station list to the dashboard dataset.

Two steps:

1. Extract (only with --xlsx): read the "Earstwhile Adilabad District Polling
   Station Mapping" workbook and write scripts/polling-stations.csv. Only the
   AC, part number, part name and polling location are kept. The workbook's
   BLO names and mobile numbers are personal data and are never written out.
   Each station is matched to a current mandal (see MATCH ORDER below).

2. Apply (always): read scripts/polling-stations.csv and write the station
   rows and coverage counts into src/data/adilabad-data.json and
   src/data/reconciliation-report.json.

    python3 scripts/build-booths.py --xlsx "/path/to/Polling Station Mapping.xlsx"
    python3 scripts/build-booths.py            # re-apply the committed CSV

MATCH ORDER for each current (SIR) part:
  sheet          mandal given in the workbook's own AC mapping tab (Khanapur, Mudhole)
  2018-list      part name equals a village in the 2018 AE polling-station list of the same AC
  census-village part name equals a 2011 Census village of a mandal in the same AC
  fuzzy          close spelling (>= 0.88 similarity) of a 2018 or Census name in the same AC
  neighbour      the matched parts just before and after its run of unmatched parts are in the same mandal
  (blank)        left unmatched; never guessed further
"""
from __future__ import annotations

import argparse
import csv
import difflib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
CSV_PATH = ROOT / "scripts" / "polling-stations.csv"
SOURCE_NAME = "Earstwhile Adilabad District Polling Station Mapping (Google Sheet, SIR PS tab)"

AC_IDS = {
    "sirpur": "sirpur",
    "asifabad": "asifabad-st",
    "khanapur": "khanapur-st",
    "adilabad": "adilabad",
    "boath": "boath-st",
    "nirmal": "nirmal",
    "mudhole": "mudhole",
}

# Workbook mandal spellings that differ from the dashboard's mandal names.
MANDAL_FIXES = {
    "dastuarabad": "dasturabad",
    "lokeswaram": "lokeshwaram",
    "rebbana": "rebbena",
    "tanur": "tanoor",
    "wankdi": "wankidi",
    "pochampad": None,  # stray blank row in the 2018 Nirmal list
}

FIELDS = ["acId", "acNo", "partNo", "partName", "location", "mandalId", "mandalMatch"]


def norm(value) -> str:
    text = str(value or "").lower()
    text = re.sub(r"\((m|ct|og|r|u|v|rural|urban)\)", " ", text)
    return re.sub(r"[^a-z]", "", text)


def load_dataset():
    return json.loads((DATA / "adilabad-data.json").read_text(encoding="utf-8"))


def mandal_lookup(dataset):
    lookup = {}
    for mandal in dataset["mandals"]:
        for name in {mandal["name"], mandal.get("censusName"), mandal.get("gisName"), mandal["id"]}:
            if name:
                lookup[norm(name)] = mandal["id"]
    return lookup


def resolve_mandal(name, lookup):
    key = norm(name)
    if not key:
        return None
    if key in MANDAL_FIXES:
        fixed = MANDAL_FIXES[key]
        return lookup.get(fixed) if fixed else None
    return lookup.get(key)


def cell(row, index):
    value = row[index] if index < len(row) else None
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def extract(xlsx: Path, dataset) -> list[dict]:
    import openpyxl

    book = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    lookup = mandal_lookup(dataset)
    mandals = {m["id"]: m for m in dataset["mandals"]}

    def rows(sheet):
        it = book[sheet].iter_rows(values_only=True)
        header = next(it)
        return header, [r for r in it if any(v not in (None, "") for v in r)]

    # Current (SIR) parts. Columns: Ac Name, Ac No, Part No, Part Name, Location Name, (BLO name, mobile: dropped)
    _, sir_rows = rows("SIR PS")
    parts = []
    for r in sir_rows:
        ac_id = AC_IDS.get(norm(cell(r, 0)))
        if not ac_id or not cell(r, 2):
            continue
        parts.append({
            "acId": ac_id,
            "acNo": cell(r, 1),
            "partNo": int(float(cell(r, 2))),
            "partName": cell(r, 3),
            "location": cell(r, 4),
            "mandalId": "",
            "mandalMatch": "",
        })

    # Mandals the workbook itself gives for current parts.
    given = {}
    _, kh = rows("Khanapur AC")  # 2018 cols 0-4 on the same row as 2023/24 cols 5-9
    for r in kh:
        mandal = resolve_mandal(cell(r, 2), lookup)
        if mandal and cell(r, 8):
            given[("khanapur-st", int(float(cell(r, 8))))] = mandal
    _, mu = rows("Mudhole AC")  # col 8 part no, col 10 mandal for the current part
    for r in mu:
        mandal = resolve_mandal(cell(r, 10), lookup)
        if mandal and cell(r, 8):
            given[("mudhole", int(float(cell(r, 8))))] = mandal

    # 2018 AE list: AC, mandal, PS no, village
    names_2018 = defaultdict(lambda: defaultdict(Counter))
    _, old = rows("2018 AE PS")
    for r in old:
        ac_id = AC_IDS.get(norm(cell(r, 0)))
        mandal = resolve_mandal(cell(r, 1), lookup)
        if ac_id and mandal and norm(cell(r, 3)):
            names_2018[ac_id][norm(cell(r, 3))][mandal] += 1

    # 2011 Census villages of mandals that touch each AC.
    census = defaultdict(lambda: defaultdict(Counter))
    for village in dataset["villages"]:
        mandal = mandals.get(village["mandalId"])
        acs = set(mandal.get("acIds") or [mandal["acId"]]) if mandal else set()
        acs.add(village["acId"])
        for ac in acs:
            census[ac][norm(village["name"])][village["mandalId"]] += 1
    for mandal in dataset["mandals"]:
        for ac in set(mandal.get("acIds") or [mandal["acId"]]):
            census[ac][norm(mandal["name"])][mandal["id"]] += 5

    def best(counter):
        (mandal, n), *rest = counter.most_common()
        return None if rest and rest[0][1] == n else mandal

    for part in parts:
        key = norm(part["partName"])
        ac = part["acId"]
        found, how = given.get((ac, part["partNo"])), "sheet"
        if not found and key in names_2018[ac]:
            found, how = best(names_2018[ac][key]), "2018-list"
        if not found and key in census[ac]:
            found, how = best(census[ac][key]), "census-village"
        if not found and len(key) >= 5:
            pool = {**census[ac], **names_2018[ac]}
            close = difflib.get_close_matches(key, list(pool), n=1, cutoff=0.88)
            if close:
                found, how = best(pool[close[0]]), "fuzzy"
        if found:
            part["mandalId"], part["mandalMatch"] = found, how

    by_ac = defaultdict(list)
    for part in parts:
        by_ac[part["acId"]].append(part)
    for ac_parts in by_ac.values():
        ac_parts.sort(key=lambda p: p["partNo"])
        i = 0
        while i < len(ac_parts):
            if ac_parts[i]["mandalId"]:
                i += 1
                continue
            j = i
            while j < len(ac_parts) and not ac_parts[j]["mandalId"]:
                j += 1
            before = ac_parts[i - 1]["mandalId"] if i > 0 else None
            after = ac_parts[j]["mandalId"] if j < len(ac_parts) else None
            if before and before == after:
                for part in ac_parts[i:j]:
                    part["mandalId"], part["mandalMatch"] = before, "neighbour"
            i = j

    parts.sort(key=lambda p: (list(AC_IDS.values()).index(p["acId"]), p["partNo"]))
    with CSV_PATH.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(parts)
    return parts


def read_csv() -> list[dict]:
    with CSV_PATH.open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    for row in rows:
        row["partNo"] = int(row["partNo"])
    return rows


def apply(parts: list[dict], dataset) -> dict:
    mandals = {m["id"]: m for m in dataset["mandals"]}
    covered_acs = sorted({p["acId"] for p in parts})

    booths = []
    for p in parts:
        mandal = mandals.get(p["mandalId"])
        booths.append({
            "id": f"{p['acId']}-{p['partNo']}",
            "acId": p["acId"],
            "acNo": p["acNo"],
            "partNo": str(p["partNo"]),
            "pollingStation": p["partName"],
            "location": p["location"],
            "mandalId": p["mandalId"] or None,
            "mandalName": mandal["name"] if mandal else None,
            "mandalMatch": p["mandalMatch"] or "unmatched",
        })
    dataset["booths"] = booths

    per_ac = Counter(b["acId"] for b in booths)
    per_mandal = Counter(b["mandalId"] for b in booths if b["mandalId"])
    for ac in dataset["constituencies"]:
        ac["boothCount"] = per_ac.get(ac["id"], 0)
        ac["boothMandalsCovered"] = len({b["mandalId"] for b in booths if b["acId"] == ac["id"] and b["mandalId"]})
        ac["boothCoverage"] = "station-list" if ac["id"] in per_ac else "not-supplied"
    for mandal in dataset["mandals"]:
        mandal_acs = set(mandal.get("acIds") or [mandal["acId"]])
        mandal["boothCount"] = per_mandal.get(mandal["id"], 0)
        if mandal_acs <= set(covered_acs):
            mandal["boothCoverage"] = "full"
        elif mandal_acs & set(covered_acs):
            mandal["boothCoverage"] = "partial"
        else:
            mandal["boothCoverage"] = "not-supplied"
    district = dataset["district"]
    district["boothCount"] = len(booths)
    district["boothCoverageMandals"] = len(per_mandal)

    matched = sum(1 for b in booths if b["mandalId"])
    summary = dataset["auditSummary"]
    summary["boothRows"] = len(booths)
    summary["boothCoverageMandals"] = len(per_mandal)

    stats = {
        "rows": len(booths),
        "acs": len(covered_acs),
        "matched": matched,
        "byMethod": dict(Counter(b["mandalMatch"] for b in booths)),
        "perAc": {ac["name"]: (per_ac.get(ac["id"], 0), ac["electors2024"]["pollingStations"]) for ac in dataset["constituencies"]},
    }

    report_path = DATA / "reconciliation-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8"))
    missing = [ac["name"] for ac in dataset["constituencies"] if ac["id"] not in per_ac]
    ssr_covered = sum(ac["electors2024"]["pollingStations"] for ac in dataset["constituencies"] if ac["id"] in per_ac)
    note = (
        f"{len(booths):,} station rows for {len(covered_acs)} of 10 ACs from the polling-station mapping sheet "
        f"(SSR-2025 summary for the same ACs: {ssr_covered:,}). No rows for {', '.join(missing)}. "
        f"{matched:,} rows matched to a current mandal. Station names and locations only; no booth electors or votes."
    )
    for check in report["checks"]:
        if check["id"] == "booths":
            check.update({"label": "Polling-station rows", "expected": ssr_covered, "actual": len(booths), "status": "warn", "note": note})
    for flag in report["flags"]:
        if flag["field"] == "booths":
            flag["message"] = (
                f"Polling-station list covers {len(covered_acs)} of 10 ACs ({len(booths):,} stations); "
                f"{', '.join(missing)} have none. Booth-level electors and votes were not supplied, so AC totals still use the SSR-2025 summary."
            )
    for field in report["fieldAvailability"]:
        if field["field"] == "Booth-level electors":
            field.update({"field": "Polling-station list (part no, name, location)", "scope": f"Station: {len(covered_acs)} of 10 ACs", "status": "partial", "source": SOURCE_NAME})
    if not any(f["field"] == "Booth-level electors and votes" for f in report["fieldAvailability"]):
        report["fieldAvailability"].append({"field": "Booth-level electors and votes", "scope": "Station", "status": "unavailable", "source": "Not in the station list"})
    if not any(s["name"].startswith("Earstwhile Adilabad") for s in report["sourceInventory"]):
        report["sourceInventory"].append({
            "name": SOURCE_NAME,
            "type": "Google Sheet",
            "usedFor": "Polling-station part numbers, names and locations for 7 ACs; mandal matching via its 2018 list. BLO names and phone numbers are not used.",
            "exists": True,
        })
    report["counts"]["pollingStationRows"] = len(booths)
    report_path.write_text(json.dumps(report, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return stats


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--xlsx", type=Path, help="Polling Station Mapping workbook to extract from")
    args = parser.parse_args()
    dataset = load_dataset()
    parts = extract(args.xlsx, dataset) if args.xlsx else read_csv()
    stats = apply(parts, dataset)
    out = DATA / "adilabad-data.json"
    original = out.read_text(encoding="utf-8")
    compact = "\n" not in original.strip()
    out.write_text(
        json.dumps(dataset, ensure_ascii=False, separators=(",", ":")) if compact else json.dumps(dataset, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(stats, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
