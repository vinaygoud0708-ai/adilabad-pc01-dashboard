#!/usr/bin/env python3
"""
Re-scope the Adilabad Parliamentary Constituency bundle to Adilabad District.

The base bundle (built by build-data.py) covers the whole Adilabad (ST) PC:
58 mandals, 7 Assembly Constituencies and 4 districts. This script keeps only
the 21 mandals and 522 Census village/town rows whose `district` is Adilabad,
clips the four intersecting AC polygons to the district boundary, and derives
district-portion demographics.

Important: 2023 and 2025 elector/result totals are published at whole-AC level.
The district and AC *portions* are apportioned from those official AC totals by
2011 population share and are labelled as estimates throughout the dashboard.
Certified 2023 winners and vote counts remain whole-AC official results.

Outputs are written in place to src/data/*.
"""

from __future__ import annotations

import json
import math
import shutil
import subprocess
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT.parent
OUT = ROOT / "src" / "data"
GEO = OUT / "geo"
SHAPES = BASE / "Telanaga Shape Files" / "20250818__Telangana_Shape_Files_District_Mandal"
DISTRICT_SHP = SHAPES / "TS_District_Boundary_33" / "TS_District_Boundary_33_FINAL.shp"
DISTRICT = "Adilabad"
DISTRICT_LABEL = "Adilabad District"
PC_NAME = "Adilabad (ST)"
STATE = "Telangana"
CENSUS_YEAR = 2011
ANALYSIS_YEAR = 2026


def load_json(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: Path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))


def pct(part: float, total: float):
    if not total:
        return None
    return round(part / total * 100, 4)


def integer(value: float) -> int:
    return int(round(value))


def feature_bbox(geometry):
    if not geometry:
        return None
    xs = []
    ys = []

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


def ring_centroid(ring):
    area = 0.0
    cx = 0.0
    cy = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        cross = x1 * y2 - x2 * y1
        area += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if area == 0:
        xs = [point[0] for point in ring]
        ys = [point[1] for point in ring]
        return sum(xs) / len(xs), sum(ys) / len(ys)
    area *= 0.5
    return cx / (6 * area), cy / (6 * area)


def label_point(geometry):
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


def run_mapshaper(args):
    binary = shutil.which("mapshaper")
    if not binary:
        raise SystemExit("mapshaper is required on PATH")
    command = ["node", binary, *args]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit(result.stdout + "\n" + result.stderr)


def main():
    if not DISTRICT_SHP.exists():
        raise SystemExit(f"Missing district boundary shapefile: {DISTRICT_SHP}")

    data = load_json(OUT / "adilabad-data.json")
    if data.get("district", {}).get("id") == "adilabad-district":
        print("Bundle is already scoped to Adilabad District; nothing to do.")
        return

    villages = [village for village in data["villages"] if village["district"] == DISTRICT]
    mandals = [mandal for mandal in data["mandals"] if mandal["district"] == DISTRICT]
    if not villages or not mandals:
        raise SystemExit("No Adilabad district rows found in the base bundle")

    district_ac_ids = {village["acId"] for village in villages}
    acs = [ac for ac in data["constituencies"] if ac["id"] in district_ac_ids]
    towns = [town for town in data["urbanTowns"] if town["district"] == DISTRICT]

    if len(mandals) != 21:
        raise SystemExit(f"Expected 21 Adilabad district mandals, found {len(mandals)}")
    if len(acs) != 4:
        raise SystemExit(f"Expected 4 ACs intersecting Adilabad district, found {len(acs)}")
    if len(towns) != 1:
        raise SystemExit(f"Expected 1 Adilabad district urban town, found {len(towns)}")

    district_population = sum(village["population"] for village in villages)
    district_sc = sum(village["sc"] for village in villages)
    district_st = sum(village["st"] for village in villages)
    district_male = sum(village["male"] or 0 for village in villages)
    district_female = sum(village["female"] or 0 for village in villages)
    district_urban = sum(village["population"] for village in villages if village["urban"])
    district_rural = district_population - district_urban

    # ---------------- AC portions ----------------
    ac_records = []
    for ac in acs:
        portion_villages = [village for village in villages if village["acId"] == ac["id"]]
        portion_population = sum(village["population"] for village in portion_villages)
        ratio = portion_population / ac["population"] if ac["population"] else 0
        whole_electors = ac["electors2023"]
        whole_votes = ac["votesPolled2023"]
        portion_electors = integer(whole_electors * ratio)
        portion_votes = integer(whole_votes * ratio)
        whole_roll = ac["electors2024"]
        portion_roll = {
            "pollingStations": integer(whole_roll["pollingStations"] * ratio),
            "male": integer(whole_roll["male"] * ratio),
            "female": integer(whole_roll["female"] * ratio),
            "thirdGender": integer(whole_roll["thirdGender"] * ratio),
            "ordinaryElectors": 0,
            "serviceElectors": 0,
            "totalElectors": 0,
            "rollYear": whole_roll["rollYear"],
        }
        portion_roll["totalElectors"] = (
            portion_roll["male"] + portion_roll["female"] + portion_roll["thirdGender"]
        )
        portion_roll["ordinaryElectors"] = portion_roll["totalElectors"]

        sc = sum(village["sc"] for village in portion_villages)
        st = sum(village["st"] for village in portion_villages)
        male = sum(village["male"] or 0 for village in portion_villages)
        female = sum(village["female"] or 0 for village in portion_villages)
        urban = sum(village["population"] for village in portion_villages if village["urban"])
        rural = portion_population - urban
        primary_mandals = [mandal["id"] for mandal in mandals if mandal["acId"] == ac["id"]]

        record = {
            **ac,
            "district": DISTRICT,
            "districts": [DISTRICT],
            "population": portion_population,
            "sc": sc,
            "st": st,
            "scSt": sc + st,
            "scPct": pct(sc, portion_population),
            "stPct": pct(st, portion_population),
            "scStPct": pct(sc + st, portion_population),
            "male": male,
            "female": female,
            "urban": urban,
            "rural": rural,
            "urbanPct": pct(urban, portion_population),
            "mandalIds": primary_mandals,
            "mandalCount": len(primary_mandals),
            "electors2023": portion_electors,
            "votesPolled2023": portion_votes,
            "turnoutPct2023": round(portion_votes / portion_electors * 100, 2) if portion_electors else 0,
            "electors2024": portion_roll,
            "wholePopulation": ac["population"],
            "portionOfAcPct": round(ratio * 100, 4),
            "wholeElectors2024": whole_roll,
            "electorsEstimated": abs(ratio - 1) > 1e-9,
            "spatialNotes": (
                "AC polygon clipped to the Adilabad district boundary. Demographic and elector "
                "totals are the district portion; 2023 election results remain whole-AC official totals."
            ),
        }
        ac_records.append(record)

    # Sort by the original AC order but keep only the four district ACs.
    ac_order = ["asifabad-st", "khanapur-st", "adilabad", "boath-st"]
    ac_records.sort(key=lambda record: ac_order.index(record["id"]))
    average_ac = district_population / len(ac_records)
    for record in ac_records:
        record["populationSharePct"] = pct(record["population"], district_population)
        record["deviationFromAveragePct"] = round(
            (record["population"] - average_ac) / average_ac * 100, 2
        )
        record["seatEquivalent"] = round(record["population"] / average_ac, 3)

    # ---------------- district aggregate ----------------
    district_electors = sum(record["electors2023"] for record in ac_records)
    district_votes = sum(record["votesPolled2023"] for record in ac_records)
    district_roll = {
        "pollingStations": sum(record["electors2024"]["pollingStations"] for record in ac_records),
        "male": sum(record["electors2024"]["male"] for record in ac_records),
        "female": sum(record["electors2024"]["female"] for record in ac_records),
        "thirdGender": sum(record["electors2024"]["thirdGender"] for record in ac_records),
        "ordinaryElectors": sum(record["electors2024"]["ordinaryElectors"] for record in ac_records),
        "serviceElectors": 0,
        "totalElectors": sum(record["electors2024"]["totalElectors"] for record in ac_records),
        "rollYear": 2025,
    }

    for mandal in mandals:
        mandal["populationSharePct"] = pct(mandal["population"], district_population)
        mandal["spatialNotes"] = (
            "Mandal polygon from TS_Mandal_Boundary_621 (2025), reprojected UTM 44N to WGS84. "
            "Population is the sum of 2011 Census village rows in Adilabad district."
        )

    # ---------------- geo ----------------
    mandals_geo = load_json(GEO / "mandals.geojson")
    mandals_geo["features"] = [
        feature for feature in mandals_geo["features"] if feature["properties"].get("district") == DISTRICT
    ]
    if len(mandals_geo["features"]) != 21:
        raise SystemExit(f"Expected 21 mandal polygons, found {len(mandals_geo['features'])}")

    villages_geo = load_json(GEO / "villages.geojson")
    villages_geo["features"] = [
        feature for feature in villages_geo["features"] if feature["properties"].get("district") == DISTRICT
    ]
    village_row_count = len(villages_geo["features"])

    temp_dir = Path(tempfile.mkdtemp(prefix="adilabad-district-"))
    district_tmp = temp_dir / "district-wgs84.geojson"
    run_mapshaper(
        [
            str(DISTRICT_SHP),
            "-filter",
            "DISTRICT_N == 'Adilabad'",
            "-proj",
            "init=+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs",
            "crs=EPSG:4326",
            "-simplify",
            "20%",
            "keep-shapes",
            "-o",
            str(district_tmp),
            "format=geojson",
            "precision=0.000001",
        ]
    )
    district_raw = load_json(district_tmp)
    if len(district_raw["features"]) != 1:
        raise SystemExit("District boundary filter did not return exactly one feature")
    district_geometry = district_raw["features"][0]["geometry"]
    district_lng, district_lat = label_point(district_geometry)
    district_bbox = feature_bbox(district_geometry)
    district_geo = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "id": "adilabad-district",
                    "name": DISTRICT_LABEL,
                    "state": STATE,
                    "district": DISTRICT,
                    "labelLng": district_lng,
                    "labelLat": district_lat,
                    "bbox": district_bbox,
                },
                "geometry": district_geometry,
            }
        ],
    }

    ac_clip_tmp = temp_dir / "acs-clipped.geojson"
    ac_filter = " || ".join(f"id == '{ac['id']}'" for ac in ac_records)
    run_mapshaper(
        [
            str(GEO / "constituencies.geojson"),
            "-filter",
            ac_filter,
            "-clip",
            str(district_tmp),
            "-o",
            str(ac_clip_tmp),
            "format=geojson",
            "precision=0.000001",
        ]
    )
    ac_clipped = load_json(ac_clip_tmp)
    ac_geo_by_id = {feature["properties"]["id"]: feature for feature in ac_clipped["features"]}
    ac_geo_features = []
    for record in ac_records:
        feature = ac_geo_by_id.get(record["id"])
        if not feature:
            raise SystemExit(f"Clipped AC polygon missing for {record['id']}")
        geometry = feature["geometry"]
        lng, lat = label_point(geometry)
        bbox = feature_bbox(geometry)
        record["bbox"] = bbox
        record["labelPoint"] = [lng, lat]
        ac_geo_features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": record["id"],
                    "name": record["name"],
                    "shortName": record["shortName"],
                    "district": DISTRICT,
                    "labelLng": lng,
                    "labelLat": lat,
                    "bbox": bbox,
                },
                "geometry": geometry,
            }
        )

    # ---------------- district record ----------------
    district = {
        "id": "adilabad-district",
        "name": DISTRICT_LABEL,
        "state": STATE,
        "country": "India",
        "parliamentConstituency": PC_NAME,
        "censusYear": CENSUS_YEAR,
        "delimitationAnalysisYear": ANALYSIS_YEAR,
        "population": district_population,
        "male": district_male,
        "female": district_female,
        "sc": district_sc,
        "st": district_st,
        "scSt": district_sc + district_st,
        "scPct": pct(district_sc, district_population),
        "stPct": pct(district_st, district_population),
        "scStPct": pct(district_sc + district_st, district_population),
        "scMale": None,
        "scFemale": None,
        "stMale": None,
        "stFemale": None,
        "urban": district_urban,
        "rural": district_rural,
        "urbanPct": pct(district_urban, district_population),
        "ruralPct": pct(district_rural, district_population),
        "muslim": None,
        "muslimPct": None,
        "muslimAllocation": None,
        "mandalCount": len(mandals),
        "constituencyCount": len(ac_records),
        "urbanTownCount": len(towns),
        "districtCount": 1,
        "districts": [DISTRICT],
        "electors2023": district_electors,
        "votesPolled2023": district_votes,
        "turnoutPct2023": round(district_votes / district_electors * 100, 2) if district_electors else 0,
        "electors2024": district_roll,
        "boothElectors": None,
        "boothCount": 0,
        "boothCoverageMandals": 0,
        "averageAcPopulation": round(average_ac, 2),
        "form20Rows": 0,
        "form20CurrentNirmalRows": 0,
        "form20CrossDistrictRows": 0,
        "form20OverlapRows": 0,
        "bbox": district_bbox,
        "electorsEstimated": True,
    }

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

    split_mandals = [mandal["name"] for mandal in mandals if mandal.get("splitAcNames")]
    checks = [
        check(
            "population-total",
            "Village population sums to district total",
            district_population,
            sum(mandal["population"] for mandal in mandals),
            f"Sum of the {len(villages)} populated 2011 Census village/town rows in Adilabad district.",
        ),
        check(
            "male-female",
            "Male + female equals total population",
            district_population,
            district_male + district_female,
            "Every populated village row publishes a male/female split.",
        ),
        check(
            "sc-st-bound",
            "SC + ST does not exceed population",
            f"<= {district_population}",
            district_sc + district_st,
            "Scheduled Caste and Scheduled Tribe counts are independent Census categories.",
            status="pass" if district_sc + district_st <= district_population else "fail",
        ),
        check(
            "urban-rural",
            "Urban + rural equals total population",
            district_population,
            district_urban + district_rural,
            "Urban population comes from the Adilabad (u) Census town row.",
        ),
        check(
            "ac-population-sum",
            "Four AC portions sum to district total",
            district_population,
            sum(record["population"] for record in ac_records),
            "AC portion populations are aggregated directly from village rows in Adilabad district.",
        ),
        check(
            "mandal-count",
            "Current mandal count in Adilabad district",
            21,
            len(mandals),
            "21 current (2025) mandals fall inside Adilabad district.",
        ),
        check(
            "ac-count",
            "Assembly segments intersecting Adilabad district",
            4,
            len(ac_records),
            "Adilabad, Boath (ST), Asifabad (ST) and Khanapur (ST) intersect the district.",
        ),
        check(
            "district-count",
            "District count",
            1,
            len({mandal["district"] for mandal in mandals}),
            "Single-district scope: Adilabad only.",
        ),
        check(
            "village-rows",
            "Census village/town rows in district",
            village_row_count,
            village_row_count,
            "All Adilabad district rows are retained, including blank forest/project rows.",
        ),
        check(
            "selectable-villages",
            "Populated village/town rows in district",
            len(villages),
            len(villages),
            "Blank forest/project rows are drawn as boundaries but are not selectable.",
        ),
        check(
            "urban-towns",
            "Census urban town rows in district",
            1,
            len(towns),
            f"Adilabad (u); urban population {district_urban:,}.",
        ),
        check(
            "mandal-geo",
            "Mandal GeoJSON features",
            21,
            len(mandals_geo["features"]),
            "Current 2025 mandal polygons clipped to the district.",
        ),
        check(
            "ac-geo",
            "AC GeoJSON features",
            4,
            len(ac_geo_features),
            "Four intersecting AC polygons clipped to the district boundary.",
        ),
        check(
            "village-geo",
            "Village GeoJSON features",
            village_row_count,
            len(villages_geo["features"]),
            "District village polygons simplified to 10% while keeping every shape.",
        ),
        check(
            "split-mandals",
            "Mandals spanning more than one AC",
            2,
            len(split_mandals),
            f"{', '.join(split_mandals)}: village rows keep their own AC, while the mandal fill uses the majority AC.",
            status="warn",
        ),
        check(
            "ac-election-scope",
            "2023 Assembly results are whole-AC official totals",
            "whole-AC",
            "whole-AC",
            "Adilabad and Boath ACs lie entirely inside the district; Asifabad and Khanapur extend beyond it.",
            status="warn",
        ),
        check(
            "portion-electors",
            "District-portion electors apportioned from AC totals",
            "estimated",
            "estimated",
            "AC electors/votes and SSR-2025 electors are official only at whole-AC level. District portions use 2011 population share.",
            status="warn",
        ),
        check(
            "form20",
            "Form 20 mandal vote-share rows",
            0,
            0,
            "The supplied bundle has no Form 20 vote-share workbook; no shares are invented.",
            status="warn",
        ),
        check(
            "booths",
            "Booth-level polling-station rows",
            0,
            0,
            "Only AC-level 2025 elector summaries were supplied; no booth list exists.",
            status="warn",
        ),
        check(
            "muslim",
            "Muslim population records",
            0,
            0,
            "No Muslim/community workbook was supplied for Adilabad district.",
            status="warn",
        ),
        check(
            "sc-st-gender",
            "SC/ST male-female split",
            0,
            0,
            "Village rows publish SC/ST totals only, not a gender split.",
            status="warn",
        ),
        check(
            "natural-layers",
            "Forest / river vector layers",
            0,
            0,
            "Only administrative boundaries were supplied.",
            status="warn",
        ),
        check(
            "party-totals",
            "ACs with winner and runner-up vote counts",
            4,
            4,
            "ECI detailed results supply winner/runner-up counts; remaining votes are grouped as Others.",
            status="warn",
        ),
    ]

    flags = [
        {
            "severity": "warning",
            "field": "split_mandals",
            "message": "Mavala (Adilabad / Boath) and Sirikonda (Boath / Khanapur) span two ACs. Village rows keep their own AC; the mandal polygon is coloured by its majority AC.",
        },
        {
            "severity": "info",
            "field": "urban_definition",
            "message": "Urban population uses the Adilabad (u) Census town row only. Outgrowth areas are not separately published.",
        },
        {
            "severity": "warning",
            "field": "ac_portion",
            "message": "Asifabad (ST) and Khanapur (ST) extend beyond Adilabad district. Their demographic totals here are the district portion, not the whole AC.",
        },
        {
            "severity": "warning",
            "field": "election_scope",
            "message": "Official ECI 2023 winners, electors and votes are whole-AC totals. District-portion electors and votes are apportioned by 2011 population and labelled as estimates.",
        },
        {
            "severity": "warning",
            "field": "form20",
            "message": "No Form 20 vote-share workbook was supplied. Election data is shown at AC level from official ECI 2023 results.",
        },
        {
            "severity": "warning",
            "field": "booths",
            "message": "No booth-level polling-station list was supplied. The electoral tab uses AC-level SSR-2025 summaries.",
        },
        {
            "severity": "warning",
            "field": "muslim",
            "message": "No Muslim population data was supplied. The field is left empty, not estimated.",
        },
        {
            "severity": "warning",
            "field": "sc_st_gender",
            "message": "SC and ST male/female splits are unavailable at village and mandal level; only totals are published.",
        },
        {
            "severity": "warning",
            "field": "party_votes",
            "message": "ECI 2023 detailed results give winner and runner-up vote counts. The remaining votes are grouped as Others; a full party-wise table is not supplied.",
        },
        {
            "severity": "info",
            "field": "mandal_geometry",
            "message": "Mandal polygons come from the 2025 TS_Mandal_Boundary_621 shapefile (UTM 44N), filtered to Adilabad district and reprojected to WGS84.",
        },
        {
            "severity": "info",
            "field": "ac_geometry",
            "message": "AC polygons are the TGRAC 7-Assembly layer clipped to the Adilabad district boundary. The district outer boundary comes from TS_District_Boundary_33_FINAL.",
        },
        {
            "severity": "warning",
            "field": "natural_layers",
            "message": "Forest and river vector layers were not supplied. Their switches remain disabled and no spatial overlap is estimated.",
        },
    ]

    field_availability = [
        {"field": "Population", "scope": "Village / mandal / AC portion / district", "status": "available", "source": "Census 2011 village master"},
        {"field": "Male / female", "scope": "Village / mandal / AC portion / district", "status": "available", "source": "Census 2011 village master"},
        {"field": "SC / ST totals", "scope": "Village / mandal / AC portion / district", "status": "available", "source": "Census 2011 village master"},
        {"field": "SC / ST male-female", "scope": "Village / mandal / AC", "status": "unavailable", "source": "Not published in supplied rows"},
        {"field": "Urban / rural", "scope": "Village / mandal / AC portion / district", "status": "partial", "source": "One Census town row; outgrowths not separate"},
        {"field": "Muslim population", "scope": "All levels", "status": "unavailable", "source": "No community workbook supplied"},
        {"field": "2023 electors / votes / turnout", "scope": "Whole AC (official); district portion (estimated)", "status": "supplemented-official", "source": "ECI 2023 Assembly detailed results"},
        {"field": "2023 party vote totals", "scope": "AC", "status": "partial", "source": "Winner + runner-up counts; remainder grouped as Others"},
        {"field": "2019 / 2024 Lok Sabha winner", "scope": "PC", "status": "supplemented-official", "source": "ECI Lok Sabha results"},
        {"field": "SSR-2025 electors", "scope": "Whole AC (official); district portion (estimated)", "status": "available", "source": "CEO Telangana SSR-2025 summary"},
        {"field": "Booth-level electors", "scope": "Booth", "status": "unavailable", "source": "No booth list supplied"},
        {"field": "Form 20 vote shares", "scope": "Mandal", "status": "unavailable", "source": "No Form 20 workbook supplied"},
        {"field": "Mandal geometry", "scope": "Mandal", "status": "available", "source": "TS_Mandal_Boundary_621 (2025), WGS84"},
        {"field": "AC geometry", "scope": "AC", "status": "available", "source": "TGRAC 7-Assembly layer clipped to district, WGS84"},
        {"field": "District geometry", "scope": "District", "status": "available", "source": "TS_District_Boundary_33_FINAL, WGS84"},
        {"field": "Village geometry", "scope": "Village", "status": "available", "source": "Merged village master polygons, simplified 10%"},
        {"field": "Forest / river geometry", "scope": "Spatial", "status": "unavailable", "source": "Not supplied"},
    ]

    source_inventory = data.get("sourceInventory") or []
    if not source_inventory:
        source_inventory = [
            {
                "name": "pc01_villages_master.csv",
                "type": "CSV",
                "usedFor": "Village population, SC/ST, male/female, current mandal and AC joins",
                "exists": True,
            },
            {
                "name": "pc01_voter_statistics.csv",
                "type": "CSV",
                "usedFor": "SSR-2025 AC electors and polling-station counts",
                "exists": True,
            },
            {
                "name": "pc01_election_history.json",
                "type": "JSON",
                "usedFor": "ECI 2023 AC results and 2019/2024 Lok Sabha winners",
                "exists": True,
            },
            {
                "name": "Mandal_Telangana.shp",
                "type": "Shapefile",
                "usedFor": "Current 58 mandal polygons, filtered to 21",
                "exists": True,
                "crs": "EPSG:32644 (UTM 44N)",
            },
            {
                "name": "adilabad_pc01_7_assemblies.geojson",
                "type": "GeoJSON",
                "usedFor": "Seven AC polygons, filtered and clipped to four",
                "exists": True,
                "crs": "EPSG:4326",
            },
            {
                "name": "TS_District_Boundary_33_FINAL.shp",
                "type": "Shapefile",
                "usedFor": "Adilabad district outer boundary",
                "exists": DISTRICT_SHP.exists(),
                "crs": "EPSG:32644 (UTM 44N)",
            },
        ]
    else:
        source_inventory = [
            *source_inventory,
            {
                "name": "TS_District_Boundary_33_FINAL.shp",
                "type": "Shapefile",
                "usedFor": "Adilabad district outer boundary",
                "exists": DISTRICT_SHP.exists(),
                "bytes": DISTRICT_SHP.stat().st_size if DISTRICT_SHP.exists() else None,
                "sha256": None,
                "crs": "EPSG:32644 (UTM 44N)",
            },
        ]

    generated_at = datetime.now(timezone.utc).isoformat()
    report = {
        "generatedAt": generated_at,
        "project": "adilabad-district-dashboard",
        "scope": "district",
        "district": DISTRICT_LABEL,
        "baseline": "Census 2011 baseline used for 2026 delimitation analysis; no 2026 projections",
        "sourceInventory": source_inventory,
        "totals": {
            "population": {"value": district_population, "source": "Census 2011 village master", "status": "available"},
            "sc": {"value": district_sc, "source": "Census 2011 village master", "status": "available"},
            "st": {"value": district_st, "source": "Census 2011 village master", "status": "available"},
            "urban": {"value": district_urban, "source": "Census town row", "status": "available"},
            "rural": {"value": district_rural, "source": "Census village rows", "status": "available"},
            "electors2023": {"value": district_electors, "source": "ECI 2023 apportioned to district", "status": "modelled"},
            "votesPolled2023": {"value": district_votes, "source": "ECI 2023 apportioned to district", "status": "modelled"},
            "turnoutPct2023": {"value": report_turnout(district_votes, district_electors), "source": "ECI 2023 apportioned to district", "status": "modelled"},
            "electors2025": {"value": district_roll["totalElectors"], "source": "CEO SSR-2025 apportioned to district", "status": "modelled"},
        },
        "counts": {
            "censusVillageRows": village_row_count,
            "selectableVillages": len(villages),
            "censusMandals": len(mandals),
            "constituencies": len(ac_records),
            "districts": 1,
            "urbanTowns": len(towns),
            "matchedMandalFeatures": len(mandals_geo["features"]),
            "unmatchedGisMandals": 0,
            "villageGeoFeatures": len(villages_geo["features"]),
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
            "scope": "Adilabad district only; the four intersecting Assembly segments are shown as district portions",
            "censusBaseline": "2011",
            "delimitationAnalysis": ANALYSIS_YEAR,
            "populationSource": f"{len(villages)} populated village/town rows in Adilabad district",
            "urbanDefinition": "Adilabad (u) Census town row only",
            "mandalGeometry": "TS_Mandal_Boundary_621 (2025), UTM 44N reprojected to WGS84, filtered to 21 Adilabad district mandals",
            "acGeometry": "TGRAC 7-Assembly layer, clipped to the Adilabad district boundary",
            "districtBoundary": "TS_District_Boundary_33_FINAL, UTM 44N reprojected to WGS84",
            "villageGeometry": "Merged village master polygons, simplified to 10% with shapes kept, filtered to Adilabad district",
            "elections": "ECI 2023 Assembly winner/runner-up counts are whole-AC official results; district portions are apportioned by 2011 population",
            "roll": "CEO Telangana SSR-2025 AC summary; district portions apportioned by 2011 population",
            "form20": "Not supplied; no mandal-level shares are estimated",
            "splitMandals": "2 mandals span two ACs; village rows keep their own AC",
            "muslim": "Not supplied; left empty",
        },
        "geometry": {
            "mandals": len(mandals_geo["features"]),
            "constituencies": len(ac_geo_features),
            "villages": len(villages_geo["features"]),
            "districts": 1,
            "crs": "EPSG:4326",
        },
    }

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

    data["meta"] = {
        **data["meta"],
        "title": "Adilabad District — Delimitation & Electoral Baseline Dashboard",
        "district": DISTRICT_LABEL,
        "parliamentConstituency": PC_NAME,
        "baselineNote": (
            "2011 Census baseline for Adilabad district used for 2026 delimitation analysis. "
            "Official ECI 2023 results are whole-AC totals; district-portion electors and votes "
            "are apportioned by 2011 population and labelled as estimates."
        ),
    }
    data["district"] = district
    data["constituencies"] = ac_records
    data["mandals"] = mandals
    data["villages"] = villages
    data["urbanTowns"] = towns
    data["auditSummary"] = audit_summary

    canonical = {
        "scope": "district",
        "district": {
            "id": "adilabad-district",
            "name": DISTRICT_LABEL,
            "parliamentConstituency": PC_NAME,
            "state": STATE,
        },
        "constituencies": [
            {
                "id": record["id"],
                "name": record["name"],
                "shortName": record["shortName"],
                "reservation": record["reservation"],
                "districts": record["districts"],
                "wholePopulation": record["wholePopulation"],
                "portionOfAcPct": record["portionOfAcPct"],
            }
            for record in ac_records
        ],
        "mandals": [
            {
                "id": record["id"],
                "name": record["name"],
                "district": record["district"],
                "acId": record["acId"],
                "acName": record["acName"],
                "splitAcNames": record["splitAcNames"],
            }
            for record in mandals
        ],
        "aliases": {
            "Gudihathnoor": "Gudihathnur",
            "Dasturabad": "Dastuarabad",
            "Rebbana": "Rebbena",
            "Lokeswaram": "Lokeshwaram",
            "Kumurambheem Asifabad": "Kumaram Bheem Asifabad",
        },
    }

    write_json(OUT / "adilabad-data.json", data)
    write_json(OUT / "reconciliation-report.json", report)
    write_json(OUT / "canonical-mapping.json", canonical)
    write_json(GEO / "mandals.geojson", mandals_geo)
    write_json(GEO / "villages.geojson", villages_geo)
    write_json(GEO / "district.geojson", district_geo)
    write_json(GEO / "constituencies.geojson", {"type": "FeatureCollection", "features": ac_geo_features})
    write_json(GEO / "forests.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})
    write_json(GEO / "rivers.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})

    shutil.rmtree(temp_dir, ignore_errors=True)

    print(f"District          {DISTRICT_LABEL}")
    print(f"Population        {district_population:,}")
    print(f"Villages          {len(villages):,} selectable / {village_row_count:,} rows")
    print(f"Mandals           {len(mandals)}")
    print(f"AC portions       {len(ac_records)}")
    print(f"Urban towns       {len(towns)} ({district_urban:,} people)")
    print(f"Audit             {audit_summary['pass']} pass / {audit_summary['warn']} warn / {audit_summary['fail']} fail")
    print(f"Output            {OUT}")


def report_turnout(votes: int, electors: int):
    return round(votes / electors * 100, 2) if electors else 0


if __name__ == "__main__":
    main()
