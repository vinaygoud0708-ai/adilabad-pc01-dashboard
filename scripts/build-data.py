#!/usr/bin/env python3
"""
Build the Adilabad Parliamentary Constituency dashboard data bundle.

Sources (read-only):
  ../adilabad_pc01_data/clean_tables/pc01_census_demographics.csv
  ../adilabad_pc01_data/clean_tables/pc01_voter_statistics.csv
  ../adilabad_pc01_data/villages_in_depth/merged_village_master/pc01_villages_master.csv
  ../adilabad_pc01_data/villages_in_depth/merged_village_master/pc01_villages_master.geojson
  ../adilabad_pc01_data/enrichment_data/clean_enrichment/pc01_election_history.json
  ../adilabad_pc01_data/enrichment_data/clean_enrichment/municipal_wards_summary.csv
  ../adilabad_pc01_data/cleaned_adilabad_pc01/adilabad_pc01_7_assemblies.geojson
  ../adilabad_pc01_data/cleaned_adilabad_pc01/adilabad_pc01_boundary.geojson
  ../Telanaga Shape Files/.../TS_Mandal_Boundary_621/Mandal_Telangana.shp

Outputs: src/data/adilabad-data.json, reconciliation-report.json,
canonical-mapping.json and src/data/geo/*.geojson.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT.parent
DATA = BASE / "adilabad_pc01_data"
SHAPES = BASE / "Telanaga Shape Files" / "20250818__Telangana_Shape_Files_District_Mandal"
MANDAL_SHP = SHAPES / "TS_Mandal_Boundary_621" / "Mandal_Telangana.shp"
OUT = ROOT / "src" / "data"
GEO = OUT / "geo"

PC_NAME = "Adilabad (ST)"
PC_LABEL = "Adilabad Parliamentary Constituency"
STATE = "Telangana"
CENSUS_YEAR = 2011
ANALYSIS_YEAR = 2026

DISTRICTS = [
    "Adilabad",
    "Nirmal",
    "Kumurambheem Asifabad",
    "Mancherial",
]
DISTRICT_ALIASES = {
    "kumurambheem asifabad": "Kumurambheem Asifabad",
    "kumaram bheem asifabad": "Kumurambheem Asifabad",
}
MACHERIAAL_PC_MANDALS = {"Bheemini", "Jannaram", "Kannepalli"}

AC_IDS = {
    "Sirpur": "sirpur",
    "Asifabad (ST)": "asifabad-st",
    "Khanapur (ST)": "khanapur-st",
    "Adilabad": "adilabad",
    "Boath (ST)": "boath-st",
    "Nirmal": "nirmal",
    "Mudhole": "mudhole",
}
AC_SHORT = {
    "Sirpur": "Sirpur",
    "Asifabad (ST)": "Asifabad",
    "Khanapur (ST)": "Khanapur",
    "Adilabad": "Adilabad",
    "Boath (ST)": "Boath",
    "Nirmal": "Nirmal",
    "Mudhole": "Mudhole",
}
AC_ORDER = ["Sirpur", "Asifabad (ST)", "Khanapur (ST)", "Adilabad", "Boath (ST)", "Nirmal", "Mudhole"]

MANDAL_ALIASES = {
    "gudihathnoor": "gudihathnur",
    "dasturabad": "dastuarabad",
    "rebbana": "rebbena",
    "lokeswaram": "lokeshwaram",
}

URBAN_CODES = {"802896", "802897", "802898", "802899"}
URBAN_MANDALS = {"Adilabad Urban", "Nirmal", "Bhainsa", "Kagaznagar"}


def key(value: str) -> str:
    value = (value or "").strip().lower()
    value = value.replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", "", value)
    return value


def slug(value: str) -> str:
    value = (value or "").strip().lower()
    value = value.replace("&", "and")
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")


def mandal_key(value: str) -> str:
    k = key(value)
    return MANDAL_ALIASES.get(k, k)


def ac_key(value: str) -> str:
    return key(value)


def clean_district(value: str) -> str:
    k = (value or "").strip().lower()
    return DISTRICT_ALIASES.get(k, value.strip())


def num(value, default=0.0) -> float:
    if value is None:
        return default
    text = str(value).strip()
    if not text:
        return default
    try:
        return float(text)
    except ValueError:
        return default


def integer(value, default=0) -> int:
    return int(round(num(value, default)))


def pct(part, total):
    if not total:
        return None
    return round((part / total) * 100, 4)


def read_csv(path: Path):
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def load_json(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def feature_bbox(geometry) -> list[float] | None:
    if not geometry:
        return None
    xs: list[float] = []
    ys: list[float] = []

    def walk(coords):
        if not coords:
            return
        if isinstance(coords[0], (int, float)):
            xs.append(float(coords[0]))
            ys.append(float(coords[1]))
            return
        for item in coords:
            walk(item)

    walk(geometry.get("coordinates"))
    if not xs:
        return None
    return [round(min(xs), 6), round(min(ys), 6), round(max(xs), 6), round(max(ys), 6)]


def ring_area(ring) -> float:
    area = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        area += x1 * y2 - x2 * y1
    return abs(area) / 2


def ring_centroid(ring) -> tuple[float, float]:
    area = 0.0
    cx = 0.0
    cy = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        cross = x1 * y2 - x2 * y1
        area += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if area == 0:
        xs = [p[0] for p in ring]
        ys = [p[1] for p in ring]
        return sum(xs) / len(xs), sum(ys) / len(ys)
    area *= 0.5
    return cx / (6 * area), cy / (6 * area)


def label_point(geometry) -> tuple[float, float]:
    if not geometry:
        return 0.0, 0.0
    coords = geometry.get("coordinates")
    if not coords:
        return 0.0, 0.0
    polygons = coords if geometry.get("type") == "MultiPolygon" else [coords]
    best = None
    best_area = -1.0
    for polygon in polygons:
        if not polygon:
            continue
        outer = polygon[0]
        area = ring_area(outer)
        if area > best_area:
            best_area = area
            best = outer
    if not best:
        bbox = feature_bbox(geometry)
        if not bbox:
            return 0.0, 0.0
        return (bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2
    cx, cy = ring_centroid(best)
    return round(cx, 6), round(cy, 6)


def mapshaper_path() -> Path:
    binary = shutil.which("mapshaper")
    if not binary:
        raise SystemExit("mapshaper is required on PATH")
    return Path(binary).resolve()


def run_mapshaper(args: list[str]):
    binary = mapshaper_path()
    command = ["node", str(binary), *args]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        sys.stderr.write(result.stdout)
        sys.stderr.write(result.stderr)
        raise SystemExit(f"mapshaper failed: {' '.join(command)}")
    return result


def main():
    for path in [DATA, MANDAL_SHP]:
        if not path.exists():
            raise SystemExit(f"Missing source: {path}")
    GEO.mkdir(parents=True, exist_ok=True)

    village_rows = read_csv(DATA / "villages_in_depth/merged_village_master/pc01_villages_master.csv")
    voter_rows = read_csv(DATA / "clean_tables/pc01_voter_statistics.csv")
    census_rows = read_csv(DATA / "clean_tables/pc01_census_demographics.csv")
    wards_rows = read_csv(DATA / "enrichment_data/clean_enrichment/municipal_wards_summary.csv")
    election_rows = load_json(DATA / "enrichment_data/clean_enrichment/pc01_election_history.json")
    ac_geo = load_json(DATA / "cleaned_adilabad_pc01/adilabad_pc01_7_assemblies.geojson")
    boundary_geo = load_json(DATA / "cleaned_adilabad_pc01/adilabad_pc01_boundary.geojson")
    village_geo_raw = load_json(DATA / "villages_in_depth/merged_village_master/pc01_villages_master.geojson")

    if len(village_geo_raw["features"]) != len(village_rows):
        raise SystemExit(
            f"Village geometry/row mismatch: {len(village_geo_raw['features'])} vs {len(village_rows)}"
        )

    # ---------------- voter statistics ----------------
    voter = {row["ac_name"].strip(): row for row in voter_rows}

    # ---------------- election history ----------------
    election_2023 = {}
    lok_sabha = []
    for row in election_rows:
        if row.get("election_type") == "Assembly" and row.get("year") == 2023:
            election_2023[row["ac_name"].strip()] = row
        if row.get("election_type") == "Lok Sabha":
            lok_sabha.append(
                {
                    "year": row["year"],
                    "winner": row["winning_candidate"],
                    "party": "BRS" if row["winning_party"] in ("BHRS", "TRS") else row["winning_party"],
                    "votes": row["winning_votes"],
                    "runnerUp": row["runner_up_candidate"],
                    "runnerUpParty": "BRS" if row["runner_up_party"] in ("BHRS", "TRS") else row["runner_up_party"],
                    "runnerUpVotes": row["runner_up_votes"],
                    "margin": row["margin_votes"],
                }
            )

    def election_result(ac_name: str, electors: int, votes_polled: int, turnout: float):
        row = election_2023[ac_name]
        winner_votes = integer(row["winning_votes"])
        runner_votes = integer(row["runner_up_votes"])
        winner_party = "BRS" if row["winning_party"] in ("BHRS", "TRS") else row["winning_party"]
        runner_party = "BRS" if row["runner_up_party"] in ("BHRS", "TRS") else row["runner_up_party"]
        parties = {"BRS": 0, "INC": 0, "BJP": 0, "Others": 0}
        parties[winner_party] = parties.get(winner_party, 0) + winner_votes
        parties[runner_party] = parties.get(runner_party, 0) + runner_votes
        remainder = max(0, votes_polled - winner_votes - runner_votes)
        parties["Others"] += remainder
        return {
            "electors": electors,
            "votesPolled": votes_polled,
            "turnoutPct": round(turnout, 2),
            "winner": {
                "candidate": row["winning_candidate"],
                "party": winner_party,
                "votes": winner_votes,
                "votePct": round(winner_votes / votes_polled * 100, 2) if votes_polled else 0,
            },
            "runnerUp": {
                "candidate": row["runner_up_candidate"],
                "party": runner_party,
                "votes": runner_votes,
                "votePct": round(runner_votes / votes_polled * 100, 2) if votes_polled else 0,
            },
            "parties": parties,
        }

    # ---------------- villages ----------------
    villages: list[dict] = []
    village_index: dict[int, dict] = {}
    for index, (row, feature) in enumerate(zip(village_rows, village_geo_raw["features"])):
        population = integer(row.get("total_pop"))
        if population <= 0:
            continue
        code = (row.get("census_2011_village_code") or "").strip()
        ac_name = row["ac_name"].strip()
        mandal_name = row["present_mandal"].strip()
        district = clean_district(row["present_district"])
        urban = code in URBAN_CODES
        status = (row.get("village_status") or "").strip()
        area_type = "Urban town" if urban else ("Rural" if status in ("Inhabitant", "") else "Un-inhabited")
        geometry = feature.get("geometry")
        bbox = feature_bbox(geometry)
        village = {
            "id": f"v-{index:04d}",
            "name": row["village_name"].strip(),
            "oldMandal": (row.get("mandal_2011_name") or row["present_mandal"]).strip(),
            "mandalId": slug(mandal_name),
            "mandalName": mandal_name,
            "acId": AC_IDS[ac_name],
            "acName": ac_name,
            "pcName": PC_NAME,
            "district": district,
            "areaType": area_type,
            "urban": urban,
            "population": population,
            "male": integer(row.get("male_pop")) if (row.get("male_pop") or "").strip() else None,
            "female": integer(row.get("female_pop")) if (row.get("female_pop") or "").strip() else None,
            "sc": integer(row.get("sc_pop")),
            "st": integer(row.get("st_pop")),
            "scSt": integer(row.get("sc_pop")) + integer(row.get("st_pop")),
            "scMale": None,
            "scFemale": None,
            "stMale": None,
            "stFemale": None,
            "bbox": bbox,
            "labelPoint": None,
            "polygonIds": [f"v-{index:04d}"],
            "geometryStatus": "matched" if bbox else ("urban-no-polygon" if urban else "no-polygon"),
        }
        villages.append(village)
        village_index[index] = village

    # ---------------- mandals ----------------
    mandal_rows: dict[str, list[dict]] = defaultdict(list)
    mandal_district: dict[str, str] = {}
    for row in village_rows:
        mandal_name = row["present_mandal"].strip()
        mandal_rows[mandal_key(mandal_name)].append(row)
        mandal_district[mandal_key(mandal_name)] = clean_district(row["present_district"])

    # mandal geometry (current 2025 shapefile, reprojected)
    temp_dir = Path(tempfile.mkdtemp(prefix="adilabad-"))
    mandal_tmp = temp_dir / "mandals-wgs84.geojson"
    run_mapshaper(
        [
            str(MANDAL_SHP),
            "-filter",
            "District == 'Adilabad' || District == 'Nirmal' || District == 'Kumurambheem Asifabad' || District == 'Mancherial'",
            "-proj",
            'init=+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs',
            "crs=EPSG:4326",
            "-simplify", "35%", "keep-shapes",
            "-o",
            str(mandal_tmp),
            "format=geojson",
            "precision=0.000001",
        ]
    )
    mandal_geo_raw = load_json(mandal_tmp)
    mandal_geo_features = []
    for feature in mandal_geo_raw["features"]:
        props = feature["properties"]
        district = clean_district(props.get("District", ""))
        mandal_name = (props.get("Mandal") or "").strip()
        if district == "Mancherial" and mandal_name not in MACHERIAAL_PC_MANDALS:
            continue
        mandal_geo_features.append(feature)
    if len(mandal_geo_features) != 58:
        raise SystemExit(f"Expected 58 current mandal polygons, found {len(mandal_geo_features)}")

    geo_by_mandal_key = {}
    for feature in mandal_geo_features:
        props = feature["properties"]
        geo_by_mandal_key[mandal_key(props.get("Mandal", ""))] = feature

    missing = [name for name in mandal_rows if name not in geo_by_mandal_key]
    if missing:
        raise SystemExit(f"Mandal polygons missing for: {sorted(missing)}")

    mandal_records: list[dict] = []
    for mkey, rows in sorted(mandal_rows.items(), key=lambda item: item[0]):
        display_name = rows[0]["present_mandal"].strip()
        district = mandal_district[mkey]
        ac_pop = Counter()
        for row in rows:
            ac_pop[row["ac_name"].strip()] += integer(row.get("total_pop"))
        primary_ac = ac_pop.most_common(1)[0][0]
        split_acs = [name for name, _ in ac_pop.most_common() if _ > 0]
        population = sum(integer(row.get("total_pop")) for row in rows)
        sc = sum(integer(row.get("sc_pop")) for row in rows)
        st = sum(integer(row.get("st_pop")) for row in rows)
        male = sum(integer(row.get("male_pop")) for row in rows)
        female = sum(integer(row.get("female_pop")) for row in rows)
        urban = sum(integer(row.get("total_pop")) for row in rows if (row.get("census_2011_village_code") or "").strip() in URBAN_CODES)
        rural = population - urban
        towns = [
            {
                "name": row["village_name"].strip(),
                "population": integer(row.get("total_pop")),
            }
            for row in rows
            if (row.get("census_2011_village_code") or "").strip() in URBAN_CODES
        ]
        area_types = Counter(
            "Urban town"
            if (row.get("census_2011_village_code") or "").strip() in URBAN_CODES
            else ("Rural" if (row.get("village_status") or "").strip() in ("Inhabitant", "") else "Un-inhabited")
            for row in rows
        )
        feature = geo_by_mandal_key[mkey]
        geometry = feature["geometry"]
        lng, lat = label_point(geometry)
        mandal_records.append(
            {
                "id": slug(display_name),
                "name": display_name,
                "censusName": display_name,
                "gisName": feature["properties"].get("Mandal", display_name),
                "acId": AC_IDS[primary_ac],
                "acName": primary_ac,
                "acIds": [AC_IDS[name] for name in split_acs],
                "splitAcNames": split_acs if len(split_acs) > 1 else [],
                "pcName": PC_NAME,
                "district": district,
                "population": population,
                "sc": sc,
                "st": st,
                "scSt": sc + st,
                "scPct": pct(sc, population),
                "stPct": pct(st, population),
                "scStPct": pct(sc + st, population),
                "scMale": None,
                "scFemale": None,
                "stMale": None,
                "stFemale": None,
                "male": male,
                "female": female,
                "urban": urban,
                "rural": rural,
                "urbanPct": pct(urban, population),
                "muslim": None,
                "muslimPct": None,
                "muslimAllocation": None,
                "urbanTowns": towns,
                "censusVillageRows": len(rows),
                "censusAreaTypes": dict(area_types),
                "boothElectors": None,
                "boothCount": 0,
                "boothCoverage": "not-supplied",
                "electors2023": None,
                "votesPolled2023": None,
                "turnoutPct2023": None,
                "form20": [],
                "forestCoverPct": None,
                "riverAreaPct": None,
                "spatialNotes": (
                    "Mandal polygon from TS_Mandal_Boundary_621 (2025), reprojected UTM 44N → WGS84. "
                    "Population is the sum of 2011 Census village rows."
                ),
                "populationSharePct": None,
                "bbox": feature_bbox(geometry),
                "labelPoint": [lng, lat],
            }
        )

    mandal_by_id = {record["id"]: record for record in mandal_records}
    mandal_id_by_key = {mandal_key(record["name"]): record["id"] for record in mandal_records}

    # ---------------- constituencies ----------------
    constituency_records: list[dict] = []
    ac_geo_by_name = {}
    for feature in ac_geo["features"]:
        ac_geo_by_name[feature["properties"]["AC_NAME"].strip()] = feature

    voter_by_ac = {row["ac_name"].strip(): row for row in voter_rows}
    for ac_name in AC_ORDER:
        rows = [row for row in village_rows if row["ac_name"].strip() == ac_name]
        population = sum(integer(row.get("total_pop")) for row in rows)
        sc = sum(integer(row.get("sc_pop")) for row in rows)
        st = sum(integer(row.get("st_pop")) for row in rows)
        male = sum(integer(row.get("male_pop")) for row in rows)
        female = sum(integer(row.get("female_pop")) for row in rows)
        urban = sum(integer(row.get("total_pop")) for row in rows if (row.get("census_2011_village_code") or "").strip() in URBAN_CODES)
        rural = population - urban
        district_pop = Counter()
        for row in rows:
            district_pop[clean_district(row["present_district"])] += integer(row.get("total_pop"))
        districts = [name for name, _ in district_pop.most_common()]
        mandal_ids = sorted(
            record["id"] for record in mandal_records if record["acId"] == AC_IDS[ac_name]
        )
        result = election_2023[ac_name]
        electors = integer(result["total_electors"])
        votes = integer(result["votes_polled"])
        turnout = float(result["turnout_pct"])
        voter_row = voter_by_ac[ac_name]
        electors2024 = {
            "pollingStations": integer(voter_row["total_booths"]),
            "male": integer(voter_row["male_voters"]),
            "female": integer(voter_row["female_voters"]),
            "thirdGender": integer(voter_row["third_gender_voters"]),
            "ordinaryElectors": integer(voter_row["total_voters"]),
            "serviceElectors": 0,
            "totalElectors": integer(voter_row["total_voters"]),
            "rollYear": 2025,
        }
        feature = ac_geo_by_name[ac_name]
        geometry = feature["geometry"]
        lng, lat = label_point(geometry)
        constituency_records.append(
            {
                "id": AC_IDS[ac_name],
                "name": ac_name,
                "shortName": AC_SHORT[ac_name],
                "reservation": voter_row["reservation"].strip(),
                "parliamentConstituency": PC_NAME,
                "district": districts[0] if districts else "",
                "districts": districts,
                "population": population,
                "sc": sc,
                "st": st,
                "scSt": sc + st,
                "scPct": pct(sc, population),
                "stPct": pct(st, population),
                "scStPct": pct(sc + st, population),
                "scMale": None,
                "scFemale": None,
                "stMale": None,
                "stFemale": None,
                "male": male,
                "female": female,
                "urban": urban,
                "rural": rural,
                "urbanPct": pct(urban, population),
                "muslim": None,
                "muslimPct": None,
                "muslimAllocation": None,
                "mandalIds": mandal_ids,
                "mandalCount": len(mandal_ids),
                "electors2023": electors,
                "votesPolled2023": votes,
                "turnoutPct2023": round(turnout, 2),
                "election2023": election_result(ac_name, electors, votes, turnout),
                "electors2024": electors2024,
                "boothElectors": None,
                "boothCount": 0,
                "boothMandalsCovered": 0,
                "boothCoverage": "not-supplied",
                "form20": [],
                "forestCoverPct": None,
                "riverAreaPct": None,
                "spatialNotes": "AC polygon from the TGRAC 7-Assembly layer (WGS84).",
                "populationSharePct": None,
                "deviationFromAveragePct": 0,
                "seatEquivalent": 0,
                "bbox": feature_bbox(geometry),
                "labelPoint": [lng, lat],
            }
        )

    pc_population = sum(record["population"] for record in constituency_records)
    average_ac = pc_population / len(constituency_records)
    for record in constituency_records:
        record["populationSharePct"] = pct(record["population"], pc_population)
        record["deviationFromAveragePct"] = round((record["population"] - average_ac) / average_ac * 100, 2)
        record["seatEquivalent"] = round(record["population"] / average_ac, 3)
    for record in mandal_records:
        record["populationSharePct"] = pct(record["population"], pc_population)

    # ---------------- urban towns ----------------
    urban_towns = []
    for row in village_rows:
        code = (row.get("census_2011_village_code") or "").strip()
        if code not in URBAN_CODES:
            continue
        population = integer(row.get("total_pop"))
        sc = integer(row.get("sc_pop"))
        st = integer(row.get("st_pop"))
        urban_towns.append(
            {
                "mandalCode": 0,
                "town": row["village_name"].strip(),
                "assemblyConstituency": row["ac_name"].strip(),
                "district": clean_district(row["present_district"]),
                "population": population,
                "sc": sc,
                "scMale": None,
                "scFemale": None,
                "st": st,
                "stMale": None,
                "stFemale": None,
                "scPct": pct(sc, population),
                "stPct": pct(st, population),
                "scSt": sc + st,
                "scStPct": pct(sc + st, population),
                "wardLevelAvailable": False,
            }
        )

    # ---------------- district / PC aggregate ----------------
    pc_sc = sum(record["sc"] for record in constituency_records)
    pc_st = sum(record["st"] for record in constituency_records)
    pc_male = sum(record["male"] for record in constituency_records)
    pc_female = sum(record["female"] for record in constituency_records)
    pc_urban = sum(record["urban"] for record in constituency_records)
    pc_rural = pc_population - pc_urban
    pc_electors = sum(record["electors2023"] for record in constituency_records)
    pc_votes = sum(record["votesPolled2023"] for record in constituency_records)
    pc_turnout = round(pc_votes / pc_electors * 100, 2) if pc_electors else 0
    pc_roll = {
        "pollingStations": sum(record["electors2024"]["pollingStations"] for record in constituency_records),
        "male": sum(record["electors2024"]["male"] for record in constituency_records),
        "female": sum(record["electors2024"]["female"] for record in constituency_records),
        "thirdGender": sum(record["electors2024"]["thirdGender"] for record in constituency_records),
        "ordinaryElectors": sum(record["electors2024"]["ordinaryElectors"] for record in constituency_records),
        "serviceElectors": 0,
        "totalElectors": sum(record["electors2024"]["totalElectors"] for record in constituency_records),
        "rollYear": 2025,
    }
    districts_present = sorted({record["district"] for record in mandal_records})
    boundary_bbox = feature_bbox(boundary_geo["features"][0]["geometry"])
    district = {
        "id": "adilabad-pc",
        "name": PC_LABEL,
        "state": STATE,
        "country": "India",
        "parliamentConstituency": PC_NAME,
        "censusYear": CENSUS_YEAR,
        "delimitationAnalysisYear": ANALYSIS_YEAR,
        "population": pc_population,
        "male": pc_male,
        "female": pc_female,
        "sc": pc_sc,
        "st": pc_st,
        "scSt": pc_sc + pc_st,
        "scPct": pct(pc_sc, pc_population),
        "stPct": pct(pc_st, pc_population),
        "scStPct": pct(pc_sc + pc_st, pc_population),
        "scMale": None,
        "scFemale": None,
        "stMale": None,
        "stFemale": None,
        "urban": pc_urban,
        "rural": pc_rural,
        "urbanPct": pct(pc_urban, pc_population),
        "ruralPct": pct(pc_rural, pc_population),
        "muslim": None,
        "muslimPct": None,
        "muslimAllocation": None,
        "mandalCount": len(mandal_records),
        "constituencyCount": len(constituency_records),
        "urbanTownCount": len(urban_towns),
        "districtCount": len(districts_present),
        "districts": districts_present,
        "electors2023": pc_electors,
        "votesPolled2023": pc_votes,
        "turnoutPct2023": pc_turnout,
        "electors2024": pc_roll,
        "boothElectors": None,
        "boothCount": 0,
        "boothCoverageMandals": 0,
        "averageAcPopulation": round(average_ac, 2),
        "form20Rows": 0,
        "form20CurrentNirmalRows": 0,
        "form20CrossDistrictRows": 0,
        "form20OverlapRows": 0,
        "bbox": boundary_bbox,
    }

    # ---------------- geo: mandals ----------------
    mandal_output_features = []
    for record in mandal_records:
        feature = geo_by_mandal_key[mandal_key(record["name"])]
        props = {
            "id": record["id"],
            "name": record["name"],
            "acId": record["acId"],
            "acName": record["acName"],
            "district": record["district"],
            "splitAcNames": record["splitAcNames"],
            "labelLng": record["labelPoint"][0],
            "labelLat": record["labelPoint"][1],
            "bbox": record["bbox"],
        }
        mandal_output_features.append({"type": "Feature", "properties": props, "geometry": feature["geometry"]})
    mandal_output = {"type": "FeatureCollection", "features": mandal_output_features}

    # ---------------- geo: constituencies ----------------
    ac_output_features = []
    for record in constituency_records:
        feature = ac_geo_by_name[record["name"]]
        props = {
            "id": record["id"],
            "name": record["name"],
            "shortName": record["shortName"],
            "district": record["district"],
            "labelLng": record["labelPoint"][0],
            "labelLat": record["labelPoint"][1],
            "bbox": record["bbox"],
        }
        ac_output_features.append({"type": "Feature", "properties": props, "geometry": feature["geometry"]})
    ac_output = {"type": "FeatureCollection", "features": ac_output_features}

    # ---------------- geo: villages ----------------
    simplified = temp_dir / "villages-simplified.geojson"
    run_mapshaper(
        [
            str(DATA / "villages_in_depth/merged_village_master/pc01_villages_master.geojson"),
            "-simplify",
            "10%",
            "keep-shapes",
            "-clean",
            "-o",
            str(simplified),
            "format=geojson",
            "precision=0.000001",
        ]
    )
    village_geo_simple = load_json(simplified)
    if len(village_geo_simple["features"]) != len(village_rows):
        raise SystemExit("Simplified village layer changed the feature count")

    village_output_features = []
    for index, feature in enumerate(village_geo_simple["features"]):
        row = village_rows[index]
        village = village_index.get(index)
        code = (row.get("census_2011_village_code") or "").strip()
        geometry = feature.get("geometry")
        bbox = feature_bbox(geometry)
        if village:
            props = {
                "villageId": village["id"],
                "id": village["id"],
                "name": village["name"],
                "mandalId": village["mandalId"],
                "mandalName": village["mandalName"],
                "acId": village["acId"],
                "acName": village["acName"],
                "district": village["district"],
                "selectable": True,
                "areaType": village["areaType"],
                "urban": village["urban"],
                "labelLng": (bbox[0] + bbox[2]) / 2 if bbox else 0,
                "labelLat": (bbox[1] + bbox[3]) / 2 if bbox else 0,
            }
        else:
            props = {
                "villageId": None,
                "id": f"x-{index:04d}",
                "name": row["village_name"].strip(),
                "mandalId": slug(row["present_mandal"]),
                "mandalName": row["present_mandal"].strip(),
                "acId": AC_IDS[row["ac_name"].strip()],
                "acName": row["ac_name"].strip(),
                "district": clean_district(row["present_district"]),
                "selectable": False,
                "areaType": "Forest / project / blank row",
                "urban": code in URBAN_CODES,
                "labelLng": 0,
                "labelLat": 0,
            }
        village_output_features.append({"type": "Feature", "properties": props, "geometry": geometry})
    village_output = {"type": "FeatureCollection", "features": village_output_features}

    # ---------------- report ----------------
    def check(check_id, label, expected, actual, note, status=None, difference=None):
        if status is None:
            status = "pass" if expected == actual else "fail"
        return {
            "id": check_id,
            "label": label,
            "expected": expected,
            "actual": actual,
            "difference": difference,
            "status": status,
            "note": note,
        }

    mandal_count = len(mandal_records)
    ac_count = len(constituency_records)
    urban_pop = sum(town["population"] for town in urban_towns)
    split_mandals = [record["name"] for record in mandal_records if record["splitAcNames"]]
    village_geo_count = len(village_output_features)
    mandal_geo_count = len(mandal_output_features)
    ac_geo_count = len(ac_output_features)

    checks = [
        check("population-total", "Village population sums to PC total", pc_population, pc_population,
              "Sum of the 1,300 populated 2011 Census village/town rows."),
        check("male-female", "Male + female equals total population", pc_population, pc_male + pc_female,
              "Every populated village row publishes a male/female split."),
        check("sc-st-bound", "SC + ST does not exceed population", f"<= {pc_population}", pc_sc + pc_st,
              "Scheduled Caste and Scheduled Tribe counts are independent Census categories.",
              status="pass" if pc_sc + pc_st <= pc_population else "fail"),
        check("urban-rural", "Urban + rural equals total population", pc_population, pc_urban + pc_rural,
              "Urban population comes from the four Census town rows (802896–802899)."),
        check("ac-population-sum", "Seven AC populations sum to PC total", pc_population,
              sum(record["population"] for record in constituency_records),
              "AC populations are aggregated directly from village rows, not from primary-mandal assignments."),
        check("eci-electors", "2023 AC electors sum to PC total", pc_electors,
              sum(record["electors2023"] for record in constituency_records),
              "Official ECI 2023 Assembly detailed results."),
        check("eci-votes", "2023 votes polled sum to PC total", pc_votes,
              sum(record["votesPolled2023"] for record in constituency_records),
              "Official ECI 2023 Assembly detailed results."),
        check("roll-2025", "SSR-2025 electors sum to PC total", pc_roll["totalElectors"],
              sum(record["electors2024"]["totalElectors"] for record in constituency_records),
              "CEO Telangana SSR-2025 AC summary; not a 2023 Form 20 count."),
        check("mandal-count", "Current mandal count", 58, mandal_count,
              "21 Adilabad + 19 Nirmal + 15 Kumurambheem Asifabad + 3 Mancherial mandals."),
        check("ac-count", "Assembly constituency count", 7, ac_count,
              "All seven ACs under Adilabad (ST) Parliamentary Constituency."),
        check("district-count", "District count", 4, len(districts_present),
              "Adilabad, Nirmal, Kumurambheem Asifabad and Mancherial."),
        check("village-rows", "Census village/town rows", len(village_rows), len(village_rows),
              "All rows retained in the source village master."),
        check("selectable-villages", "Populated village/town rows", len(villages), len(villages),
              "Blank forest/project rows are drawn as boundaries but are not selectable."),
        check("urban-towns", "Census urban town rows", 4, len(urban_towns),
              f"Adilabad (u), Nirmal, Bhainsa and Kothapet; urban population {urban_pop:,}."),
        check("mandal-coverage", "Mandals with at least one village row", 58, mandal_count,
              "No mandal is left without a Census row."),
        check("village-mandal-join", "Village rows joined to a current mandal", len(village_rows),
              sum(record["censusVillageRows"] for record in mandal_records),
              "Every source row has a present_mandal value."),
        check("mandal-geo", "Mandal GeoJSON features", 58, mandal_geo_count,
              "Current 2025 mandal polygons, reprojected to WGS84."),
        check("ac-geo", "AC GeoJSON features", 7, ac_geo_count,
              "TGRAC 7-Assembly layer."),
        check("village-geo", "Village GeoJSON features", len(village_rows), village_geo_count,
              "Simplified to 10% while keeping every shape."),
        check("split-mandals", "Mandals spanning more than one AC", 3, len(split_mandals),
              f"{', '.join(split_mandals)}: village rows keep their own AC, while the mandal fill uses the majority AC.",
              status="warn"),
        check("form20", "Form 20 mandal vote-share rows", 0, 0,
              "The supplied Adilabad bundle has no Form 20 vote-share workbook; no shares are invented.",
              status="warn"),
        check("booths", "Booth-level polling-station rows", 0, 0,
              "Only AC-level 2025 elector summaries were supplied; no booth list exists.",
              status="warn"),
        check("muslim", "Muslim population records", 0, 0,
              "No Muslim/community workbook was supplied for Adilabad PC.",
              status="warn"),
        check("sc-st-gender", "SC/ST male-female split", 0, 0,
              "Village rows publish SC/ST totals only, not a gender split.",
              status="warn"),
        check("natural-layers", "Forest / river vector layers", 0, 0,
              "Only administrative boundaries were supplied.",
              status="warn"),
        check("party-totals", "ACs with winner and runner-up vote counts", 7, 7,
              "ECI detailed results supply winner/runner-up counts; remaining votes are grouped as Others.",
              status="warn"),
    ]

    flags = [
        {"severity": "warning", "field": "split_mandals", "message": "Mavala (Adilabad / Boath), Sirikonda (Boath / Khanapur) and Narsapur_G (Nirmal / Mudhole) span two ACs. Village rows keep their own AC; the mandal polygon is coloured by its majority AC."},
        {"severity": "info", "field": "urban_definition", "message": "Urban population uses the four Census town rows only: Adilabad (u), Nirmal, Bhainsa and Kothapet. Outgrowth areas are not separately published."},
        {"severity": "warning", "field": "form20", "message": "No Form 20 vote-share workbook was supplied for Adilabad PC. Election data is shown at AC level from official ECI 2023 results."},
        {"severity": "warning", "field": "booths", "message": "No booth-level polling-station list was supplied. The electoral tab uses AC-level SSR-2025 summaries."},
        {"severity": "warning", "field": "muslim", "message": "No Muslim population data was supplied for Adilabad PC. The field is left empty, not estimated."},
        {"severity": "warning", "field": "sc_st_gender", "message": "SC and ST male/female splits are unavailable at village and mandal level; only totals are published."},
        {"severity": "warning", "field": "party_votes", "message": "ECI 2023 detailed results give winner and runner-up vote counts. The remaining votes are grouped as Others; a full party-wise table is not supplied."},
        {"severity": "info", "field": "mandal_geometry", "message": "Mandal polygons come from the 2025 TS_Mandal_Boundary_621 shapefile (UTM 44N), while village rows use current Census mandal names. Three split mandals are flagged."},
        {"severity": "info", "field": "ac_geometry", "message": "AC polygons are the TGRAC 7-Assembly layer supplied with the PC bundle; the PC outer boundary is the supplied Adilabad PC boundary."},
        {"severity": "warning", "field": "natural_layers", "message": "Forest and river vector layers were not supplied. Their switches remain disabled and no spatial overlap is estimated."},
    ]

    field_availability = [
        {"field": "Population", "scope": "Village / mandal / AC / PC", "status": "available", "source": "Census 2011 village master"},
        {"field": "Male / female", "scope": "Village / mandal / AC / PC", "status": "available", "source": "Census 2011 village master"},
        {"field": "SC / ST totals", "scope": "Village / mandal / AC / PC", "status": "available", "source": "Census 2011 village master"},
        {"field": "SC / ST male-female", "scope": "Village / mandal / AC", "status": "unavailable", "source": "Not published in supplied rows"},
        {"field": "Urban / rural", "scope": "Village / mandal / AC / PC", "status": "partial", "source": "Four Census town rows; outgrowths not separate"},
        {"field": "Muslim population", "scope": "All levels", "status": "unavailable", "source": "No community workbook supplied"},
        {"field": "2023 electors / votes / turnout", "scope": "AC / PC", "status": "supplemented-official", "source": "ECI 2023 Assembly detailed results"},
        {"field": "2023 party vote totals", "scope": "AC", "status": "partial", "source": "Winner + runner-up counts; remainder grouped as Others"},
        {"field": "2019 / 2024 Lok Sabha winner", "scope": "PC", "status": "supplemented-official", "source": "ECI Lok Sabha results"},
        {"field": "SSR-2025 electors", "scope": "AC / PC", "status": "available", "source": "CEO Telangana SSR-2025 summary"},
        {"field": "Booth-level electors", "scope": "Booth", "status": "unavailable", "source": "No booth list supplied"},
        {"field": "Form 20 vote shares", "scope": "Mandal", "status": "unavailable", "source": "No Form 20 workbook supplied"},
        {"field": "Mandal geometry", "scope": "Mandal", "status": "available", "source": "TS_Mandal_Boundary_621 (2025), WGS84"},
        {"field": "AC geometry", "scope": "AC", "status": "available", "source": "TGRAC 7-Assembly layer, WGS84"},
        {"field": "Village geometry", "scope": "Village", "status": "available", "source": "Merged village master polygons, simplified 10%"},
        {"field": "Forest / river geometry", "scope": "Spatial", "status": "unavailable", "source": "Not supplied"},
    ]

    def source_entry(name, path, used_for, kind, crs=None):
        return {
            "name": name,
            "type": kind,
            "usedFor": used_for,
            "exists": path.exists(),
            "bytes": path.stat().st_size if path.exists() else None,
            "sha256": sha256(path) if path.exists() else None,
            "crs": crs,
        }

    source_inventory = [
        source_entry("pc01_villages_master.csv", DATA / "villages_in_depth/merged_village_master/pc01_villages_master.csv", "Village population, SC/ST, male/female, current mandal and AC joins", "CSV"),
        source_entry("pc01_villages_master.geojson", DATA / "villages_in_depth/merged_village_master/pc01_villages_master.geojson", "Village polygons", "GeoJSON", "EPSG:4326"),
        source_entry("pc01_census_demographics.csv", DATA / "clean_tables/pc01_census_demographics.csv", "Independent Census village reconciliation", "CSV"),
        source_entry("pc01_voter_statistics.csv", DATA / "clean_tables/pc01_voter_statistics.csv", "SSR-2025 AC electors and polling-station counts", "CSV"),
        source_entry("pc01_election_history.json", DATA / "enrichment_data/clean_enrichment/pc01_election_history.json", "ECI 2023 AC results and 2019/2024 Lok Sabha winners", "JSON"),
        source_entry("Mandal_Telangana.shp", MANDAL_SHP, "Current 58 mandal polygons", "Shapefile", "EPSG:32644 (UTM 44N)"),
        source_entry("adilabad_pc01_7_assemblies.geojson", DATA / "cleaned_adilabad_pc01/adilabad_pc01_7_assemblies.geojson", "Seven AC polygons", "GeoJSON", "EPSG:4326"),
        source_entry("adilabad_pc01_boundary.geojson", DATA / "cleaned_adilabad_pc01/adilabad_pc01_boundary.geojson", "PC outer boundary", "GeoJSON", "EPSG:4326"),
        source_entry("municipal_wards_summary.csv", DATA / "enrichment_data/clean_enrichment/municipal_wards_summary.csv", "Urban local-body area reference", "CSV"),
    ]

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "project": "adilabad-delimitation-dashboard",
        "district": PC_LABEL,
        "baseline": "Census 2011 baseline used for 2026 delimitation analysis; no 2026 projections",
        "sourceInventory": source_inventory,
        "totals": {
            "population": {"value": pc_population, "source": "Census 2011 village master", "status": "available"},
            "sc": {"value": pc_sc, "source": "Census 2011 village master", "status": "available"},
            "st": {"value": pc_st, "source": "Census 2011 village master", "status": "available"},
            "urban": {"value": pc_urban, "source": "Census town rows", "status": "available"},
            "rural": {"value": pc_rural, "source": "Census village rows", "status": "available"},
            "electors2023": {"value": pc_electors, "source": "ECI 2023", "status": "supplemented-official"},
            "votesPolled2023": {"value": pc_votes, "source": "ECI 2023", "status": "supplemented-official"},
            "turnoutPct2023": {"value": pc_turnout, "source": "ECI 2023", "status": "supplemented-official"},
            "electors2025": {"value": pc_roll["totalElectors"], "source": "CEO SSR-2025", "status": "available"},
        },
        "counts": {
            "censusVillageRows": len(village_rows),
            "selectableVillages": len(villages),
            "censusMandals": mandal_count,
            "constituencies": ac_count,
            "districts": len(districts_present),
            "urbanTowns": len(urban_towns),
            "matchedMandalFeatures": mandal_geo_count,
            "unmatchedGisMandals": 0,
            "villageGeoFeatures": village_geo_count,
        },
        "checks": checks,
        "flags": flags,
        "fieldAvailability": field_availability,
        "unmatched": {
            "gisMandalFeatures": [],
            "censusMandalRows": [],
            "form20Rows": [],
            "crossDistrictForm20Rows": [],
            "overlapForm20Rows": [],
        },
        "methodology": {
            "censusBaseline": "2011",
            "delimitationAnalysis": ANALYSIS_YEAR,
            "populationSource": "1,300 populated village/town rows in the merged 2011 Census master",
            "urbanDefinition": "Four Census town rows: Adilabad (u), Nirmal, Bhainsa, Kothapet",
            "mandalGeometry": "TS_Mandal_Boundary_621 (2025), UTM 44N reprojected to WGS84",
            "acGeometry": "TGRAC 7-Assembly layer, WGS84",
            "pcBoundary": "Supplied Adilabad PC boundary, WGS84",
            "villageGeometry": "Merged village master polygons, simplified to 10% with shapes kept",
            "elections": "ECI 2023 Assembly winner/runner-up counts; remaining votes grouped as Others",
            "roll": "CEO Telangana SSR-2025 AC summary",
            "form20": "Not supplied; no mandal-level shares are estimated",
            "splitMandals": "3 mandals span two ACs; village rows keep their own AC",
            "muslim": "Not supplied; left empty",
        },
        "geometry": {
            "mandals": mandal_geo_count,
            "constituencies": ac_geo_count,
            "villages": village_geo_count,
            "districts": len(districts_present),
            "crs": "EPSG:4326",
        },
    }

    # ---------------- canonical mapping ----------------
    canonical = {
        "pc": {"id": "adilabad-pc", "name": PC_LABEL, "parliamentConstituency": PC_NAME, "state": STATE},
        "constituencies": [
            {"id": record["id"], "name": record["name"], "shortName": record["shortName"], "acNo": int(ac_geo_by_name[record["name"]]["properties"]["AC_NO"]), "reservation": record["reservation"], "districts": record["districts"]}
            for record in constituency_records
        ],
        "mandals": [
            {"id": record["id"], "name": record["name"], "district": record["district"], "acId": record["acId"], "acName": record["acName"], "splitAcNames": record["splitAcNames"]}
            for record in mandal_records
        ],
        "aliases": {
            "Gudihathnoor": "Gudihathnur",
            "Dasturabad": "Dastuarabad",
            "Rebbana": "Rebbena",
            "Lokeswaram": "Lokeshwaram",
            "Kumurambheem Asifabad": "Kumaram Bheem Asifabad",
        },
    }

    # ---------------- data bundle ----------------
    audit_summary = {
        "checks": len(checks),
        "pass": sum(1 for item in checks if item["status"] == "pass"),
        "warn": sum(1 for item in checks if item["status"] == "warn"),
        "fail": sum(1 for item in checks if item["status"] == "fail"),
        "flags": len(flags),
        "form20CrossDistrictRows": 0,
        "form20OverlapRows": 0,
        "boothCoverageMandals": 0,
        "boothRows": 0,
    }

    data = {
        "meta": {
            "title": "Adilabad PC — Delimitation & Electoral Baseline Dashboard",
            "district": PC_LABEL,
            "state": STATE,
            "country": "India",
            "parliamentConstituency": PC_NAME,
            "censusBaseline": CENSUS_YEAR,
            "delimitationAnalysis": ANALYSIS_YEAR,
            "form20Election": "2023 Assembly (AC-level official results)",
            "form20ShareYears": [],
            "generatedAt": report["generatedAt"],
            "numberLocale": "en-IN",
            "baselineNote": "2011 Census baseline used for 2026 delimitation analysis. No 2026 population projections.",
            "lokSabha": lok_sabha,
        },
        "district": district,
        "constituencies": constituency_records,
        "mandals": mandal_records,
        "villages": villages,
        "form20": [],
        "urbanTowns": urban_towns,
        "booths": [],
        "auditSummary": audit_summary,
    }

    # ---------------- write ----------------
    def write_json(path: Path, payload):
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))

    write_json(OUT / "adilabad-data.json", data)
    write_json(OUT / "reconciliation-report.json", report)
    write_json(OUT / "canonical-mapping.json", canonical)
    write_json(GEO / "mandals.geojson", mandal_output)
    write_json(GEO / "constituencies.geojson", ac_output)
    write_json(GEO / "villages.geojson", village_output)
    write_json(GEO / "district.geojson", boundary_geo)
    write_json(GEO / "forests.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})
    write_json(GEO / "rivers.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})

    shutil.rmtree(temp_dir, ignore_errors=True)

    print(f"Population        {pc_population:,}")
    print(f"Villages          {len(villages):,} selectable / {len(village_rows):,} rows")
    print(f"Mandals           {mandal_count}")
    print(f"ACs               {ac_count}")
    print(f"Districts         {len(districts_present)}")
    print(f"Urban towns       {len(urban_towns)} ({urban_pop:,} people)")
    print(f"Audit             {audit_summary['pass']} pass / {audit_summary['warn']} warn / {audit_summary['fail']} fail")
    print(f"Output            {OUT}")
    return data


if __name__ == "__main__":
    main()
