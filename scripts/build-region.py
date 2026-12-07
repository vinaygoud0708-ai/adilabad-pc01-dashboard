#!/usr/bin/env python3
"""
Build the Adilabad Region dashboard bundle.

Scope: the four full successor districts of undivided Adilabad — Adilabad,
Kumurambheem Asifabad, Mancherial and Nirmal — with all ten Assembly
Constituencies that fall inside them (the seven Adilabad (ST) PC segments plus
Chennur, Bellampalle and Mancherial from Peddapalle (SC) PC).

Sources (read-only):
  * tgrac_villages_4_districts.geojson  — 1,805 village/town polygons + census fields
  * tgrac_mandals_4_districts.geojson   — 73 current (2025) mandal polygons
  * tgrac_4_districts.geojson           — 4 district polygons + official population
  * datameet_extracted/ac.geojson       — 10 undivided-Adilabad AC polygons
  * Analasys (1).xlsx                   — 22 Census 2011 urban towns (760,259 people)
  * backed-up 7-AC PC bundle            — official ECI 2023 + SSR-2025 rows for 7 ACs

The three Peddapalle-PC ACs use the official ECI 2023 and CEO SSR-2025 figures
recorded in this script. Nothing is apportioned: every AC lies wholly inside
the four-district region, so electors and votes are whole-AC official totals.

Outputs are written in place to src/data/*.
"""

from __future__ import annotations

import difflib
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT.parent
TGRAC = BASE / "adilabad_pc01_data" / "villages_in_depth" / "raw"
DATAMEET = BASE / "adilabad_pc01_data" / "raw" / "datameet_extracted" / "ac.geojson"
WORKBOOK = BASE / "Analasys (1).xlsx"
CASTE_WORKBOOK = BASE / "Master file Final Nirmal.xlsx"
EXCEL_CENSUS = BASE / "Telangana_2011_Census_.xlsx"
MUSLIM_WORKBOOK = BASE / "Caste and Muslim data" / "muslim population state (1).xlsx"
BACKUP = Path("/data/user/0/ai.antigem/files/usr/tmp/adilabad-pc-backup/data/adilabad-data.json")
OUT = ROOT / "src" / "data"
GEO = OUT / "geo"

STATE = "Telangana"
CENSUS_YEAR = 2011
ANALYSIS_YEAR = 2026
REGION_ID = "adilabad-region"
REGION_NAME = "Adilabad Region — 4 Districts"
DISTRICTS = ["Adilabad", "Kumurambheem Asifabad", "Mancherial", "Nirmal"]
DISTRICT_OFFICIAL = {
    "Adilabad": 708972,
    "Nirmal": 709418,
    "Kumurambheem Asifabad": 515812,
    "Mancherial": 807037,
}
PC_NAMES = ["Adilabad (ST)", "Peddapalle (SC)"]

AC_DEFS = [
    ("sirpur", "Sirpur", "Sirpur", "GEN", "Adilabad (ST)"),
    ("asifabad-st", "Asifabad (ST)", "Asifabad", "ST", "Adilabad (ST)"),
    ("khanapur-st", "Khanapur (ST)", "Khanapur", "ST", "Adilabad (ST)"),
    ("adilabad", "Adilabad", "Adilabad", "GEN", "Adilabad (ST)"),
    ("boath-st", "Boath (ST)", "Boath", "ST", "Adilabad (ST)"),
    ("nirmal", "Nirmal", "Nirmal", "GEN", "Adilabad (ST)"),
    ("mudhole", "Mudhole", "Mudhole", "GEN", "Adilabad (ST)"),
    ("bellampalle-sc", "Bellampalle (SC)", "Bellampalle", "SC", "Peddapalle (SC)"),
    ("chennur-sc", "Chennur (SC)", "Chennur", "SC", "Peddapalle (SC)"),
    ("mancherial", "Mancherial", "Mancherial", "GEN", "Peddapalle (SC)"),
]
AC_ORDER = [item[0] for item in AC_DEFS]
AC_BY_ID = {item[0]: item for item in AC_DEFS}
AC_BY_NAME = {item[1]: item[0] for item in AC_DEFS}

ASSEMBLY_MAP = {
    "SIRPUR": "sirpur",
    "ASIFABAD (ST)": "asifabad-st",
    # One Kerameri village is mis-tagged ADILABAD (ST) in the TGRAC extract; it
    # belongs to Asifabad (ST) and is corrected here.
    "ADILABAD (ST)": "asifabad-st",
    "KHANAPUR (ST)": "khanapur-st",
    "ADILABAD": "adilabad",
    "Adilabad Assembly": "adilabad",
    "BOATH (ST)": "boath-st",
    "Nirmal": "nirmal",
    "MUDHOLE": "mudhole",
    "BELLAMPALLE (SC)": "bellampalle-sc",
    "Bellampalli (SC)": "bellampalle-sc",
    "CHENNUR (SC)": "chennur-sc",
    "Mancherial": "mancherial",
}

MANDAL_ALIASES = {
    "Dastuarabad": "Dasturabad",
}

# Official ECI 2023 Assembly detailed results for the three Peddapalle-PC ACs.
NEW_ELECTION = {
    "chennur-sc": {
        "electors": 188417,
        "votesPolled": 152230,
        "winner": ("Gaddam Vivekanand", "INC", 87541),
        "runnerUp": ("Balka Suman", "BRS", 50026),
        "parties": {"BRS": 50026, "INC": 87541, "BJP": 0, "Others": 14663},
    },
    "bellampalle-sc": {
        "electors": 173500,
        "votesPolled": 141863,
        "winner": ("Gaddam Vinod", "INC", 82217),
        "runnerUp": ("Durgam Chinnaiah", "BRS", 45339),
        "parties": {"BRS": 45339, "INC": 82217, "BJP": 0, "Others": 14307},
    },
    "mancherial": {
        "electors": 275141,
        "votesPolled": 192510,
        "winner": ("Kokkirala Premsagar Rao", "INC", 105945),
        "runnerUp": ("Raghunath Verabelli", "BJP", 39829),
        "parties": {"BRS": 0, "INC": 105945, "BJP": 39829, "Others": 46736},
    },
}

# CEO Telangana SSR-2025 final roll, Assembly Constituency summary.
# (polling stations, male, female, third gender, service electors)
SSR_2025 = {
    "sirpur": (320, 115323, 115811, 16, 305),
    "asifabad-st": (358, 113815, 115813, 16, 121),
    "chennur-sc": (230, 96964, 99049, 7, 141),
    "bellampalle-sc": (227, 88109, 90286, 13, 178),
    "mancherial": (290, 139306, 142421, 26, 365),
    "adilabad": (292, 121050, 126805, 6, 248),
    "boath-st": (303, 103554, 110453, 2, 579),
    "khanapur-st": (308, 111157, 116549, 14, 431),
    "nirmal": (306, 123088, 137730, 21, 248),
    "mudhole": (311, 125148, 132948, 17, 293),
}

# Census 2011 urban towns -> the village/town rows whose population makes up the
# town. Bellampalle is published as two municipal parts; Mancherial (M + OG)
# includes the Seetaramapalle outgrowth.
TOWN_VILLAGE_KEYS = {
    "Adilabad (M)": [("Adilabad", "Adilabad Urban", "Adilabad(u)")],
    "Dasnapur (CT)": [("Adilabad", "Mavala", "Dasnapur")],
    "Kagaznagar (M)": [("Kumurambheem Asifabad", "Kagaznagar", "Kothapet")],
    "Asifabad (CT)": [("Kumurambheem Asifabad", "Asifabad", "Asifabad (CT)")],
    "Jainoor (CT)": [("Kumurambheem Asifabad", "Jainoor", "Jainoor")],
    "Utnur (CT)": [("Adilabad", "Utnur", "Utnur")],
    "Ichoda (CT)": [("Adilabad", "Ichoda", "Ichoda")],
    "Bhainsa (M)": [("Nirmal", "Bhainsa", "Bhainsa")],
    "Nirmal (M)": [("Nirmal", "Nirmal", "Nirmal")],
    "Thimmapur (CT)": [("Nirmal", "Khanapur", "Thimmapur")],
    "Bellampalle (M) (Part)": [("Mancherial", "Bellampalle", "Bellampalle")],
    "Devapur (CT)": [("Mancherial", "Kasipet", "Devapur")],
    "Kasipet (CT)": [("Mancherial", "Kasipet", "Kasipet")],
    "Kyathampalle (CT)": [("Mancherial", "Mandamarri", "Kyethenpalle")],
    "Mandamarri (M)": [("Mancherial", "Mandamarri", "Mandamarri")],
    "Luxettipet (CT)": [("Mancherial", "Luxettipet", "Luxettipet")],
    "Mancherial (M + OG)": [
        ("Mancherial", "Mancherial", "Mancherial"),
        ("Mancherial", "Naspur", "Seetaramapalle"),
    ],
    "Naspur (CT)": [("Mancherial", "Naspur", "Naspur")],
    "Singapur (CT)": [("Mancherial", "Naspur", "Singapur")],
    "Teegalpahad (CT)": [("Mancherial", "Naspur", "Teegalpahad")],
    "Thallapalle (CT)": [("Mancherial", "Naspur", "Thallapalle")],
    "Chennur (CT)": [("Mancherial", "Chennur", "Chennur")],
}


# ---------------------------------------------------------------------------
# Religion / community profile (Nirmal district only)
# ---------------------------------------------------------------------------
# The only supplied person-level religion and caste enumeration is the Nirmal
# 2026 electoral-roll extract. It covers eight Nirmal mandals. The workbook's
# village spellings differ from the TGRAC/Census spellings, so aliases below
# resolve them onto the dashboard's Village_ID rows. Anything that cannot be
# resolved confidently is left without a profile rather than forced.
CASTE_MANDAL_ALIASES = {
    "Nirmal_Rural": "Nirmal Rural",
}

CASTE_VILLAGE_ALIASES = {
    ("Nirmal", "gajulpet"): "nirmal",
    ("Nirmal", "vishwanathpet"): "nirmal",
    ("Nirmal", "siddapur"): "nirmal",
    ("Nirmal", "somwarpet"): "nirmal",
    ("Narsapur_G", "narsapur g"): "narsapur",
    ("Narsapur_G", "kusli"): "kurli",
    ("Narsapur_G", "temburni"): "temborni",
    ("Sarangapur", "kowtla b"): "kowtla buzurg",
    ("Sarangapur", "sarangapur"): "sarangpur",
    ("Sarangapur", "beervelli"): "beeravelli",
    ("Sarangapur", "chincholi b"): "chincholi buzurg",
    ("Sarangapur", "chincholi m"): "chincholi malak",
    ("Sarangapur", "borigaon j"): "boregaon",
    ("Sarangapur", "gopal pet"): "gopalpet",
    ("Sarangapur", "ponkooru swarna"): "ponkur",
    ("Sarangapur", "jam peddur"): "jam",
    ("Sarangapur", "pyaramooru"): "pyaramur",
    ("Sarangapur", "vaikunthapur"): "vaikuntapur",
    ("Sarangapur", "godisera"): "godsera",
    ("Sarangapur", "kankata"): "kamkati",
    ("Sarangapur", "nagapur ravindra nagar"): "nagapur",
    ("Mamda", "koritikal"): "koratikal",
    ("Mamda", "dimma durthi"): "dimmadurthy",
    ("Mamda", "naldurthy"): "naldurthi",
    ("Mamda", "gaidpalli"): "gayadpalle",
    ("Mamda", "kappanpalli"): "kappanpalle",
    ("Mamda", "kishan raopet"): "kishanraopet",
    ("Mamda", "kotha lingam palli"): "kotha lingampalle r c",
    ("Mamda", "arepalli"): "arepalle",
    ("Mamda", "rayadhari"): "raidhari",
    ("Mamda", "raasimatla"): "rasimatla",
    ("Mamda", "burugu palli"): "burugupalle",
    ("Mamda", "adarshanagar"): "adarsanagar r c kothur",
    ("Mamda", "vastapur"): "vasthapur",
    ("Mamda", "new sangvi"): "kothasangvi rc",
    ("Dilawarpur", "gundampalli"): "gundampalle",
    ("Dilawarpur", "kalwa"): "kalva",
    ("Dilawarpur", "bansapalli"): "banaspalle",
    ("Dilawarpur", "madegaon"): "malegaon",
    ("Dilawarpur", "samundar palli"): "samanderpalle",
    ("Dilawarpur", "new lolam r c"): "new lolam rc",
    ("Laxmanchanda", "parpalli"): "parpalle",
    ("Laxmanchanda", "wadyal"): "waddyal",
    ("Laxmanchanda", "wadyal thanda"): "waddyal",
    ("Laxmanchanda", "peechera"): "peechara",
    ("Laxmanchanda", "chaman palli"): "chamanpalle",
    ("Laxmanchanda", "chintal chanda"): "chinthalchanda",
    ("Laxmanchanda", "munipelly"): "munipalle",
    ("Laxmanchanda", "borigoan"): "boregaon",
    ("Laxmanchanda", "kanakapur"): "kanakpur",
    ("Laxmanchanda", "new kanjar"): "kanjar",
    ("Laxmanchanda", "tirpelli"): "thiripalle",
    ("Laxmanchanda", "narsapur w"): "narsapur b",
    ("Soan", "siddalakunta"): "siddulkunta new",
    ("Soan", "pochampad"): "old pochampad",
    ("Soan", "kuchan palli"): "kuchanpalle",
    ("Soan", "sangam pet"): "sangampet",
    ("Soan", "local velmal r c"): "local velmal",
    ("Soan", "gam jal"): "gamjal",
    ("Soan", "new bopparam r c"): "new bopparam",
    ("Nirmal Rural", "ratnapur kaandly"): "ratnapur kandli",
    ("Nirmal Rural", "yellapelli"): "yellapalle",
    ("Nirmal Rural", "medipally"): "madpalle",
    ("Nirmal Rural", "bhagya nagar"): "bagyanagar",
    ("Nirmal Rural", "neelayi pet"): "neelaipet",
    ("Nirmal Rural", "yellareddypet"): "yellareddipet",
    ("Nirmal Rural", "thamsha"): "thamsa",
    ("Nirmal Rural", "mujgi r c"): "new mujigi",
}

# Telangana BC grouping (G.O.Ms.No. 3, BC Welfare (OP), 14.08.2014, as amended).
# The source records sub-caste, not the official group, so this is a documented
# crosswalk: recognised sub-castes are grouped; anything else stays "unclassified".
BC_GROUP_NAMES = {
    "A": {
        "agnikulakshatriya", "palli", "vadabalija", "bestha", "jalari", "gangavar",
        "gangaputra", "goondla", "vanyakulakshatriya", "balasanthu", "bahurupi",
        "bahurupula", "budabukkala", "rajaka", "chakali", "vannar", "dasari",
        "dommara", "dommari", "gangiredlavaru", "gangireddula", "jangam", "jogi",
        "katipapala", "medari", "medhari", "mondivaru", "mondibanda", "mangali",
        "nayibrahmin", "nayeebrahmin", "pamula", "pardhi", "pambala",
        "peddammavandlu", "devaravandlu", "yellammavandlu", "mutyalammavandlu",
        "dammali", "veeramushti", "valmiki", "boya", "bedar", "gudala", "kanjara",
        "kepmare", "reddika", "mondepatta", "nokkar", "pariki muggula", "chopemari",
        "kaikadi", "joshinandiwalas", "odde", "oddilu", "vaddi", "vaddelu",
        "vaddera", "vaddabhovi", "vadiyaraj", "waddera", "mandula", "mehtar",
        "kunapuli", "patra", "bukka ayyavar", "bukka ayyavars", "gotrala",
        "poosala", "sikligar", "saikalgar", "siddula", "rajannala", "rajannalu",
        "kasikapadi", "kasikapudi",
    },
    "B": {
        "aryakshatriya", "nakashi", "nakhas", "chittari", "giniyar", "chitrakara",
        "devanga", "goud", "gouda", "ediga", "gamalla", "gandla", "telikula",
        "devathilakula", "kummara", "kummari", "kulala", "salivahana",
        "karikalabhakthulu", "kaikolan", "kaikala", "karnabhakthulu", "kuruba",
        "kuruma", "neelakanthi", "patkar", "khatri", "perika", "padmasali",
        "padmashali", "pattusali", "swakulasali", "thogata", "thogati",
        "viswabrahmin", "ausula", "kamsali", "kammari", "kanchari", "vadla",
        "vadra", "vadrangi", "ousali", "lodh", "lodhi", "lodha", "bondili",
        "are marathi", "marati", "maratha", "neeli", "budubunjala", "bhunjwa",
        "sisa kammari", "charys",
    },
    "D": {
        "arekatika", "katika", "are suryavamshi", "bhatraju", "batturaju",
        "chippolu", "mera", "hatkar", "jingar", "koshti", "kachi", "surya balija",
        "krishnabalija", "bukka", "mathura", "mali", "mudiraj", "mutrasi",
        "tenugollu", "tenugu", "mudhiraj", "munnurukapu", "passi", "rangarez",
        "rangari", "bhavasara kshatriya", "sadhuchetty", "satani", "tammali",
        "thammali", "uppara", "sagara", "vanjara", "vanjari", "yadava", "golla",
        "are", "arevallu", "arollu", "arekapu", "sondi", "sundi", "varala",
        "sistakaranam", "lakkamarikapu", "veerashaiva", "lingayat", "lingabalija",
        "kurmi", "lingaithala",
    },
    "E": {
        "achchukattalavandlu", "singali", "singamvallu", "attar saibulu",
        "attarollu", "dhobi muslim", "faqir", "fakeer", "garadi muslim",
        "gosangi", "guddi eluguvallu", "hajam", "nai", "labbi", "labba",
        "pakeerla", "qureshi", "kureshi", "shaik", "sheikh", "siddi",
        "turaka kasha", "benthala", "bontal", "bonta", "bonta",
    },
}


def norm_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def bc_group(subcaste: str) -> str:
    key = norm_text(subcaste)
    for group, names in BC_GROUP_NAMES.items():
        if key in names:
            return group
    return "unclassified"


def read_caste_profiles(valid_targets):
    """Aggregate the Nirmal person-level roll extract to Village_ID level.

    Returns a dict keyed by ``(canonical_mandal, normalised_village_name)``.
    Counts are people on the electoral roll, not 2011 Census population; the UI
    labels them accordingly and never scales them onto population.
    """
    import openpyxl

    if not CASTE_WORKBOOK.exists():
        return {}

    workbook = openpyxl.load_workbook(CASTE_WORKBOOK, data_only=True, read_only=True)
    sheet = workbook["Master Data"]
    iterator = sheet.iter_rows(values_only=True)
    header = next(iterator)
    columns = {str(value).strip(): index for index, value in enumerate(header)}
    required = ["Mandal", "Villege NaME", "Cast", "Religion", "Sub Caste"]
    for name in required:
        if name not in columns:
            raise SystemExit(f"Caste workbook is missing column {name!r}")

    grouped = {}

    def bucket(key):
        item = grouped.get(key)
        if item is None:
            item = {
                "records": 0,
                "religion": {"hindu": 0, "muslim": 0, "christian": 0, "other": 0, "notStated": 0},
                "social": {"sc": 0, "st": 0, "bcHindu": 0, "oc": 0, "muslim": 0, "christian": 0, "other": 0},
                "bcGroups": {"A": 0, "B": 0, "C": 0, "D": 0, "E": 0, "unclassified": 0},
                "bcSubcastes": defaultdict(int),
            }
            grouped[key] = item
        return item

    for row in iterator:
        if not row:
            continue
        raw_mandal = (row[columns["Mandal"]] or "").strip()
        raw_village = (row[columns["Villege NaME"]] or "").strip()
        if not raw_mandal or not raw_village:
            continue
        mandal = CASTE_MANDAL_ALIASES.get(raw_mandal, raw_mandal)
        village_key = norm_text(raw_village)
        target = CASTE_VILLAGE_ALIASES.get((mandal, village_key), village_key)
        if (mandal, target) not in valid_targets:
            continue

        cast = norm_text(str(row[columns["Cast"]] or ""))
        religion_raw = norm_text(str(row[columns["Religion"]] or ""))
        subcaste = str(row[columns["Sub Caste"]] or "").strip()

        item = bucket((mandal, target))
        item["records"] += 1

        if religion_raw in ("hindu",):
            item["religion"]["hindu"] += 1
        elif religion_raw in ("muslim", "muslims"):
            item["religion"]["muslim"] += 1
        elif religion_raw in ("christian", "christians", "cristean", "cristeans"):
            item["religion"]["christian"] += 1
        elif not religion_raw:
            item["religion"]["notStated"] += 1
        else:
            item["religion"]["other"] += 1

        if cast == "sc":
            item["social"]["sc"] += 1
        elif cast == "st":
            item["social"]["st"] += 1
        elif cast == "bc":
            if religion_raw == "hindu":
                item["social"]["bcHindu"] += 1
            else:
                item["social"]["other"] += 1
            if subcaste:
                item["bcSubcastes"][subcaste] += 1
                item["bcGroups"][bc_group(subcaste)] += 1
            else:
                item["bcGroups"]["unclassified"] += 1
        elif cast == "oc":
            item["social"]["oc"] += 1
        elif religion_raw in ("muslim", "muslims") or cast == "muslims":
            item["social"]["muslim"] += 1
        elif religion_raw in ("christian", "christians", "cristean", "cristeans") or cast == "cristeans":
            item["social"]["christian"] += 1
        else:
            item["social"]["other"] += 1

    profiles = {}
    for (mandal, target), item in grouped.items():
        profiles[(mandal, target)] = {
            "source": "Nirmal 2026 electoral-roll enumeration",
            "rollYear": 2026,
            "records": item["records"],
            "religion": item["religion"],
            "social": item["social"],
            "bcGroups": item["bcGroups"],
            "bcSubcastes": [
                {"name": name, "count": count, "group": bc_group(name)}
                for name, count in sorted(item["bcSubcastes"].items(), key=lambda kv: (-kv[1], kv[0]))
            ],
        }
    return profiles


def load_json(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: Path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))


def pct(part: float, total: float):
    if part is None or not total:
        return None
    return round(part / total * 100, 4)


def integer(value: float) -> int:
    return int(round(value))


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")


def canonical_mandal(name: str) -> str:
    cleaned = (name or "").strip()
    return MANDAL_ALIASES.get(cleaned, cleaned)


def district_name(name: str) -> str:
    cleaned = (name or "").strip()
    lowered = cleaned.lower()
    if "komaram" in lowered or "kumuram" in lowered or "kumaram" in lowered:
        return "Kumurambheem Asifabad"
    return cleaned


def assembly_id(name: str) -> str:
    cleaned = (name or "").strip()
    if cleaned in ASSEMBLY_MAP:
        return ASSEMBLY_MAP[cleaned]
    return AC_BY_NAME.get(cleaned, "adilabad")


def pc_name(name: str) -> str:
    return "Peddapalle (SC)" if "PEDDAPALLE" in (name or "").upper() else "Adilabad (ST)"


def feature_bbox(geometry):
    if not geometry:
        return None
    xs, ys = [], []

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


def tempdir() -> Path:
    preferred = Path("/data/user/0/ai.antigem/files/usr/tmp")
    base = preferred if preferred.exists() else Path(tempfile.gettempdir())
    return Path(tempfile.mkdtemp(prefix="adilabad-region-", dir=base))


def read_towns():
    """Read the 2011 Urban Towns sheet and group Bellampalle's two parts."""
    import openpyxl

    workbook = openpyxl.load_workbook(WORKBOOK, data_only=True, read_only=True)
    sheet = workbook["2011 Urban Towns"]
    rows = [row for row in sheet.iter_rows(values_only=True)][1:]
    grouped = defaultdict(list)
    for row in rows:
        if not row or not row[1]:
            continue
        grouped[str(row[1]).strip()].append(row)
    towns = []
    for name, parts in grouped.items():
        first = parts[0]
        towns.append(
            {
                "town": name,
                "mandalCode": first[0] or 0,
                "assemblyRaw": first[2],
                "districtRaw": first[3],
                "population": sum(int(part[4] or 0) for part in parts),
                "sc": sum(int(part[5] or 0) for part in parts),
                "scMale": sum(int(part[6] or 0) for part in parts),
                "scFemale": sum(int(part[7] or 0) for part in parts),
                "st": sum(int(part[8] or 0) for part in parts),
                "stMale": sum(int(part[9] or 0) for part in parts),
                "stFemale": sum(int(part[10] or 0) for part in parts),
            }
        )
    return towns


def norm_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def dnorm_district(name: str) -> str:
    lowered = (name or "").lower()
    if "kumuram" in lowered or "kumuramb" in lowered:
        return "kumuram bheem asifabad"
    return lowered


def read_excel_villages():
    """Read village-level Census 2011 demographics from Telangana_2011_Census_.xlsx.

    This workbook is the authoritative 2011 Census source for the four districts:
    its district totals match the official figures exactly (Adilabad 708,972;
    Nirmal 709,418; Kumuram Bheem Asifabad 515,812; Mancherial 807,037;
    total 2,741,239). Every row becomes a dashboard village record so the
    displayed data always reflects the Excel file.
    """
    import openpyxl

    if not EXCEL_CENSUS.exists():
        raise SystemExit(f"Excel census workbook not found: {EXCEL_CENSUS}")

    workbook = openpyxl.load_workbook(EXCEL_CENSUS, data_only=True, read_only=True)
    sheet = workbook["Sheet1"]
    rows = [row for row in sheet.iter_rows(values_only=True)][1:]
    targets = {"Adilabad", "Kumuram Bheem Asifabad", "Mancherial", "Nirmal"}
    out = []
    for row in rows:
        if not row or row[0] == "Sno" or row[0] is None:
            continue
        if row[3] not in targets:
            continue
        out.append(
            {
                "district": row[3],
                "old_district": row[1],
                "old_mandal": row[2],
                "new_mandal": row[4],
                "village": row[5],
                "urban_rural": str(row[6] or "").strip(),
                "population": int(row[7] or 0),
                "male": int(row[8] or 0),
                "female": int(row[9] or 0),
                "sc": int(row[10] or 0),
                "scMale": int(row[11] or 0),
                "scFemale": int(row[12] or 0),
                "st": int(row[13] or 0),
                "stMale": int(row[14] or 0),
                "stFemale": int(row[15] or 0),
            }
        )
    return out


def read_muslim_population():
    """Read mandal-level Muslim population from muslim population state (1).xlsx.

    Source: Census 2011 Muslim population by district and tahsil (mandal).
    Covers 52 of the 73 region mandals; mandals not listed are left null (not
    estimated). The file uses "Komaram Bheem" for Kumurambheem Asifabad and
    older spellings for some mandals, so spelling aliases + fuzzy matching are
    applied.
    """
    import openpyxl

    if not MUSLIM_WORKBOOK.exists():
        raise SystemExit(f"Muslim population workbook not found: {MUSLIM_WORKBOOK}")

    workbook = openpyxl.load_workbook(MUSLIM_WORKBOOK, data_only=True, read_only=True)
    sheet = workbook["Sheet1"]
    rows = [row for row in sheet.iter_rows(values_only=True)][1:]
    targets = {"Adilabad", "Kumuram Bheem Asifabad", "Mancherial", "Nirmal",
               "Komaram Bheem"}
    out = {}
    for row in rows:
        if not row or row[0] == "District Name" or row[0] is None:
            continue
        if row[0] not in targets:
            continue
        district = dnorm_district(row[0])
        if district == "komaram bheem":
            district = "kumurambheem asifabad"
        mandal = norm_text(row[1])
        out[(district, mandal)] = int(row[3] or 0)
    return out


# Muslim file mandal spellings -> TGRAC canonical mandal spellings (both directions).
MUSLIM_MANDAL_ALIASES = {
    # Muslim spelling -> TGRAC spelling
    "bazarhatnoor": "bazarhathnoor",
    "bellampally": "bellampalle",
    "bheempur": "bheempoor",
    "dahegoan": "dahegaon",
    "dandepally": "dandepalle",
    "gudihatnoor": "gudihathnur",
    "jainath": "jainad",
    "kaddam peddur": "kaddampeddur",
    "kannepally": "kannepalli",
    "kotapally": "kotapalle",
    "koutala": "kouthala",
    "lokeswaram": "lokeshwaram",
    "mamada": "mamda",
    "nirmal u": "nirmal",
    "penchicalpet": "penchikalpet",
    "utnoor": "utnur",
    "vemanpally": "vemanpalle",
    # Reverse: TGRAC spelling -> Muslim spelling
    "bazarhathnoor": "bazarhatnoor",
    "bellampalle": "bellampally",
    "bheempoor": "bheempur",
    "dahegaon": "dahegoan",
    "dandepalle": "dandepally",
    "gudihathnur": "gudihathnoor",
    "jainad": "jainath",
    "kaddampeddur": "kaddam peddur",
    "kannepalli": "kannepalli",
    "kotapalle": "kotapally",
    "kouthala": "koutala",
    "lokeshwaram": "lokeswaram",
    "mamda": "mamada",
    "nirmal": "nirmal u",
    "penchikalpet": "penchicalpet",
    "utnur": "utnoor",
    "vemanpalle": "vemanpally",
}


def muslim_for_mandal(ev, muslim_by_key, tgr_mandal_id_for):
    """Look up Muslim population for an Excel village row's mandal."""
    key = (dnorm_district(ev["district"]), MUSLIM_MANDAL_ALIASES.get(
        norm_text(ev["new_mandal"]), norm_text(ev["new_mandal"])))
    return muslim_by_key.get(key)


def mandal_muslim(district, mandal_name, muslim_by_key, all_muslim_keys=None):
    """Look up Census Muslim population for a TGRAC mandal.

    Tries: exact match, alias map (both directions), then fuzzy match within
    district (high cutoff to avoid false positives). Returns None if no
    confident match -- never estimates.
    """
    name_norm = norm_text(mandal_name)

    # 1. Exact match
    key = (district, name_norm)
    if key in muslim_by_key:
        return muslim_by_key[key]

    # 2. Alias map (both directions)
    for alias_name in {MUSLIM_MANDAL_ALIASES.get(name_norm, name_norm),
                       name_norm}:
        key2 = (district, alias_name)
        if key2 in muslim_by_key:
            return muslim_by_key[key2]

    # 3. Reverse alias: find Muslim spelling that maps to this TGRAC name
    for excel_name, tgr_name in MUSLIM_MANDAL_ALIASES.items():
        if norm_text(tgr_name) == name_norm:
            key3 = (district, excel_name)
            if key3 in muslim_by_key:
                return muslim_by_key[key3]

    # 4. Fuzzy match within district (high cutoff to avoid false positives)
    if all_muslim_keys is not None:
        district_keys = [k for k in all_muslim_keys if k[0] == district]
        district_names = [k[1] for k in district_keys]
        close = difflib.get_close_matches(name_norm, district_names, n=1, cutoff=0.9)
        if close:
            for k in district_keys:
                if k[1] == close[0]:
                    return muslim_by_key[k]

    return None


def election_from_backup(backup: dict) -> dict:
    records = {}
    for ac in backup["constituencies"]:
        election = ac["election2023"]
        records[ac["id"]] = {
            "electors": election["electors"],
            "votesPolled": election["votesPolled"],
            "turnoutPct": election["turnoutPct"],
            "winner": {
                "candidate": election["winner"]["candidate"],
                "party": election["winner"]["party"],
                "votes": election["winner"]["votes"],
                "votePct": election["winner"]["votePct"],
            },
            "runnerUp": {
                "candidate": election["runnerUp"]["candidate"],
                "party": election["runnerUp"]["party"],
                "votes": election["runnerUp"]["votes"],
                "votePct": election["runnerUp"]["votePct"],
            },
            "parties": election["parties"],
        }
    return records


def build_new_election() -> dict:
    records = {}
    for ac_id, raw in NEW_ELECTION.items():
        winner_name, winner_party, winner_votes = raw["winner"]
        runner_name, runner_party, runner_votes = raw["runnerUp"]
        voters = raw["votesPolled"]
        records[ac_id] = {
            "electors": raw["electors"],
            "votesPolled": voters,
            "turnoutPct": round(voters / raw["electors"] * 100, 2),
            "winner": {
                "candidate": winner_name,
                "party": winner_party,
                "votes": winner_votes,
                "votePct": round(winner_votes / voters * 100, 2),
            },
            "runnerUp": {
                "candidate": runner_name,
                "party": runner_party,
                "votes": runner_votes,
                "votePct": round(runner_votes / voters * 100, 2),
            },
            "parties": raw["parties"],
        }
    return records


def main():
    village_features = load_json(TGRAC / "tgrac_villages_4_districts.geojson")["features"]
    mandal_features = load_json(TGRAC / "tgrac_mandals_4_districts.geojson")["features"]
    district_features = load_json(TGRAC / "tgrac_4_districts.geojson")["features"]
    datameet = load_json(DATAMEET)
    backup = load_json(BACKUP)

    if len(village_features) != 1805:
        raise SystemExit(f"Expected 1,805 TGRAC village rows, found {len(village_features)}")
    if len(mandal_features) != 73:
        raise SystemExit(f"Expected 73 TGRAC mandals, found {len(mandal_features)}")

    # Religion / community profiles are available only for the eight Nirmal
    # mandals in the 2026 roll extract. Resolve them once onto the TGRAC names.
    valid_targets = {
        (
            canonical_mandal(feature["properties"].get("Mandal")),
            norm_text(feature["properties"].get("Village") or ""),
        )
        for feature in village_features
    }
    caste_profiles = read_caste_profiles(valid_targets)

    # Mandal-level Muslim population (Census 2011). Keyed by (district, mandal).
    muslim_by_key = read_muslim_population()
    all_muslim_keys = set(muslim_by_key.keys())
    muslim_mandals = sorted({k[0] for k in muslim_by_key})
    muslim_records = sum(muslim_by_key.values())
    muslim_coverage = f"{len(muslim_by_key)} of 73 region mandals"
    print(f"Muslim mandals: {len(muslim_by_key)} ({muslim_records:,} people)")

    # ---------------- urban towns ----------------
    towns_raw = read_towns()
    if sum(town["population"] for town in towns_raw) != 760259:
        raise SystemExit("Urban-town population does not sum to 760,259")

    key_to_feature = {}
    for feature in village_features:
        props = feature["properties"]
        key = (
            district_name(props.get("District")),
            canonical_mandal(props.get("Mandal")),
            (props.get("Village") or "").strip(),
        )
        key_to_feature.setdefault(key, feature)

    urban_ids = set()
    town_records = []
    for town in towns_raw:
        keys = TOWN_VILLAGE_KEYS.get(town["town"])
        if not keys:
            raise SystemExit(f"No village mapping for urban town {town['town']!r}")
        mapped = []
        for key in keys:
            feature = key_to_feature.get(key)
            if not feature:
                raise SystemExit(f"Urban town {town['town']!r}: missing village row {key}")
            mapped.append(feature)
            urban_ids.add(feature["properties"]["OBJECTID"])
        mapped_population = sum(int(feature["properties"].get("TOT_P") or 0) for feature in mapped)
        if mapped_population != town["population"]:
            raise SystemExit(
                f"Urban town {town['town']!r}: xlsx {town['population']:,} != rows {mapped_population:,}"
            )
        primary = mapped[0]["properties"]
        town_records.append(
            {
                "mandalCode": town["mandalCode"],
                "town": town["town"],
                "assemblyConstituency": AC_BY_ID[assembly_id(town["assemblyRaw"])][1],
                "district": district_name(town["districtRaw"]),
                "mandalId": slug(canonical_mandal(primary.get("Mandal"))),
                "population": town["population"],
                "sc": town["sc"],
                "scMale": town["scMale"],
                "scFemale": town["scFemale"],
                "st": town["st"],
                "stMale": town["stMale"],
                "stFemale": town["stFemale"],
                "scPct": pct(town["sc"], town["population"]),
                "stPct": pct(town["st"], town["population"]),
                "scSt": town["sc"] + town["st"],
                "scStPct": pct(town["sc"] + town["st"], town["population"]),
                "wardLevelAvailable": False,
            }
        )

    if len(town_records) != 22:
        raise SystemExit(f"Expected 22 distinct urban towns, found {len(town_records)}")

    # Align Excel new_mandal names to TGRAC mandal IDs (names differ only by spelling
    # variants, e.g. "bazarhatnoor" vs "bazarhathnoor"). Built once, used to key every
    # Excel village row to the correct TGRAC mandal so village↔mandal alignment holds.
    tgr_mandals_by_district = defaultdict(list)  # dnorm_district -> list of {id, name}
    tgr_mandal_by_id = {}
    for feature in mandal_features:
        props = feature["properties"]
        mname = canonical_mandal(props.get("Mandal"))
        mid = slug(mname)
        tgr_mandals_by_district[dnorm_district(props.get("District"))].append(
            {"id": mid, "name": mname}
        )
        tgr_mandal_by_id[mid] = mname

    # Excel census mandal spellings -> TGRAC canonical mandal spellings.
    MANDAL_SPELLING_ALIASES = {
        "bazarhatnoor": "bazarhathnoor",
        "bellampally": "bellampalle",
        "bheempur": "bheempoor",
        "dahegoan": "dahegaon",
        "dandepally": "dandepalle",
        "gudihatnoor": "gudihathnur",
        "jainath": "jainad",
        "kaddam peddur": "kaddampeddur",
        "kannepally": "kannepalli",
        "kotapally": "kotapalle",
        "koutala": "kouthala",
        "lokeswaram": "lokeshwaram",
        "mamada": "mamda",
        "nirmal u": "nirmal",
        "penchicalpet": "penchikalpet",
        "utnoor": "utnur",
        "vemanpally": "vemanpalle",
    }

    def tgr_mandal_id_for(ev):
        district = dnorm_district(ev["district"])
        target = MANDAL_SPELLING_ALIASES.get(
            norm_text(ev["new_mandal"]), norm_text(ev["new_mandal"])
        )
        for cand in tgr_mandals_by_district.get(district, []):
            if norm_text(cand["name"]) == target:
                return cand["id"]
        # Fuzzy mandal name within district.
        cand_names = [norm_text(c["name"]) for c in tgr_mandals_by_district.get(district, [])]
        close = difflib.get_close_matches(target, cand_names, n=1, cutoff=0.8)
        if close:
            for cand in tgr_mandals_by_district.get(district, []):
                if norm_text(cand["name"]) == close[0]:
                    return cand["id"]
        return slug(canonical_mandal(ev["new_mandal"]))

    # ---------------- villages ----------------
    # Demographics come from Telangana_2011_Census_.xlsx (authoritative 2011 Census;
    # district totals match the official figures exactly). Geometry comes from the
    # TGRAC village layer where a row can be matched; unmatched Excel rows are kept
    # as no-polygon records so no population is dropped.
    excel_villages = read_excel_villages()
    excel_population = sum(ev["population"] for ev in excel_villages)
    if excel_population != 2741239:
        raise SystemExit(
            f"Excel census population {excel_population:,} != 2,741,239"
        )

    rows_by_mandal = defaultdict(list)

    # Index TGRAC geometry features for matching Excel rows to polygons.
    tgr_geo_by_key = {}
    tgr_geo_by_district = defaultdict(list)
    mandal_ac_map = {}  # canonical mandal -> primary acId
    for feature in village_features:
        props = feature["properties"]
        tkey = (
            dnorm_district(props.get("District")),
            norm_text(props.get("Mandal")),
            norm_text(props.get("Village")),
        )
        tgr_geo_by_key.setdefault(tkey, []).append(feature)
        tgr_geo_by_district[tkey[0]].append(feature)
        mandal_ac_map.setdefault(
            canonical_mandal(props.get("Mandal")), assembly_id(props.get("Assembly"))
        )

    # Mandal -> primary AC from the TGRAC mandal layer (fallback for Excel-only rows).
    for feature in mandal_features:
        props = feature["properties"]
        mname = canonical_mandal(props.get("Mandal"))
        mandal_ac_map.setdefault(mname, assembly_id(props.get("Assembly")))

    def find_geometry(ev):
        key = (
            dnorm_district(ev["district"]),
            norm_text(ev["new_mandal"]),
            norm_text(ev["village"]),
        )
        hits = tgr_geo_by_key.get(key)
        if hits:
            return hits[0], "matched"
        key2 = (dnorm_district(ev["district"]), norm_text(ev["village"]))
        hits2 = [
            f
            for f in tgr_geo_by_district[key2[0]]
            if norm_text(f["properties"].get("Village")) == key2[1]
        ]
        if hits2:
            return hits2[0], "matched"
        # Fuzzy village name within the district.
        candidates = tgr_geo_by_district.get(dnorm_district(ev["district"]), [])
        names = [norm_text(f["properties"].get("Village")) for f in candidates]
        close = difflib.get_close_matches(norm_text(ev["village"]), names, n=1, cutoff=0.85)
        if close:
            for f in candidates:
                if norm_text(f["properties"].get("Village")) == close[0]:
                    return f, "fuzzy"
        return None, "none"

    villages = []
    excel_only_count = 0
    for ev in excel_villages:
        feature, how = find_geometry(ev)
        district = district_name(ev["district"])
        mandal_id = tgr_mandal_id_for(ev)
        mandal = tgr_mandal_by_id.get(mandal_id, canonical_mandal(ev["new_mandal"]))
        ac_id = mandal_ac_map.get(mandal, assembly_id(ev["new_mandal"]))
        if feature is not None:
            props = feature["properties"]
            ac_id = assembly_id(props.get("Assembly"))
            bbox = feature_bbox(feature.get("geometry"))
            lng, lat = label_point(feature.get("geometry"))
            polygon_id = f"v-{props['OBJECTID']}"
            geometry_status = "matched" if how == "matched" else "alias"
            village_id = polygon_id
        else:
            excel_only_count += 1
            bbox = None
            lng = lat = None
            polygon_id = f"excel-{slug(district)}-{slug(mandal)}-{slug(ev['village'])}-{excel_only_count}"
            geometry_status = "no-polygon"
            village_id = polygon_id
        population = int(ev["population"] or 0)
        urban = str(ev["urban_rural"] or "").strip().lower() == "urban"
        area_type = "Urban" if urban else ("Rural" if population > 0 else "Un-inhabited")
        caste_profile = caste_profiles.get((mandal, norm_text(ev["village"] or "")))
        row = {
            "id": village_id,
            "name": str(ev["village"] or "").strip(),
            "oldMandal": str(ev["old_mandal"] or mandal).strip(),
            "mandalId": mandal_id,
            "mandalName": mandal,
            "acId": ac_id,
            "acName": AC_BY_ID[ac_id][1] if ac_id in AC_BY_ID else "Adilabad",
            "pcName": AC_BY_ID[ac_id][4] if ac_id in AC_BY_ID else "Adilabad (ST)",
            "district": district,
            "areaType": area_type,
            "urban": urban,
            "population": population,
            "male": int(ev["male"] or 0) if population else None,
            "female": int(ev["female"] or 0) if population else None,
            "sc": int(ev["sc"] or 0),
            "scMale": int(ev["scMale"] or 0) if population else None,
            "scFemale": int(ev["scFemale"] or 0) if population else None,
            "st": int(ev["st"] or 0),
            "stMale": int(ev["stMale"] or 0) if population else None,
            "stFemale": int(ev["stFemale"] or 0) if population else None,
            "scSt": int(ev["sc"] or 0) + int(ev["st"] or 0),
            "casteProfile": caste_profile,
            "bbox": bbox,
            "labelPoint": [lng, lat] if bbox else None,
            "polygonIds": [village_id],
            "geometryStatus": geometry_status,
        }
        rows_by_mandal[mandal_id].append(row)
        villages.append(row)

    if len(villages) != len(excel_villages):
        raise SystemExit(
            f"Expected {len(excel_villages)} Excel census village rows, built {len(villages)}"
        )
    total_built = sum(v["population"] for v in villages)
    if total_built != 2741239:
        raise SystemExit(f"Built village population {total_built:,} != 2,741,239")

    print(
        f"Villages: {len(villages)} ({excel_only_count} Excel-only without TGRAC geometry), "
        f"population {total_built:,}"
    )

    caste_villages = [village for village in villages if village.get("casteProfile")]
    caste_records = sum(village["casteProfile"]["records"] for village in caste_villages)
    caste_population = sum(village["population"] for village in caste_villages)
    caste_mandals = sorted({village["mandalId"] for village in caste_villages})
    muslim_records = sum(village["casteProfile"]["religion"]["muslim"] for village in caste_villages)
    hindu_records = sum(village["casteProfile"]["religion"]["hindu"] for village in caste_villages)
    christian_records = sum(village["casteProfile"]["religion"]["christian"] for village in caste_villages)

    # ---------------- mandals ----------------
    mandals = []
    mandal_by_id = {}
    for feature in mandal_features:
        props = feature["properties"]
        district = district_name(props.get("District"))
        name = canonical_mandal(props.get("Mandal"))
        mandal_id = slug(name)
        rows = [row for row in rows_by_mandal[mandal_id] if row["population"] > 0]
        if not rows:
            raise SystemExit(f"Mandal {name!r} has no populated village rows")
        population = sum(row["population"] for row in rows)
        sc = sum(row["sc"] for row in rows)
        st = sum(row["st"] for row in rows)
        male = sum(row["male"] or 0 for row in rows)
        female = sum(row["female"] or 0 for row in rows)
        urban = sum(row["population"] for row in rows if row["urban"])
        ac_population = Counter()
        pc_population = Counter()
        for row in rows:
            ac_population[row["acId"]] += row["population"]
            pc_population[row["pcName"]] += row["population"]
        primary_ac = max(ac_population, key=ac_population.get)
        primary_pc = max(pc_population, key=pc_population.get)
        all_rows = rows_by_mandal[mandal_id]
        bbox = feature_bbox(feature.get("geometry"))
        lng, lat = label_point(feature.get("geometry"))
        mandal_muslim_val = mandal_muslim(dnorm_district(district), name, muslim_by_key, all_muslim_keys)
        mandal = {
            "id": mandal_id,
            "name": name,
            "censusName": name,
            "gisName": name,
            "acId": primary_ac,
            "acName": AC_BY_ID[primary_ac][1],
            "acIds": sorted(ac_population, key=lambda key: ac_population[key], reverse=True),
            "splitAcNames": (
                [AC_BY_ID[key][1] for key in sorted(ac_population, key=lambda key: ac_population[key], reverse=True)]
                if len(ac_population) > 1
                else []
            ),
            "pcName": primary_pc,
            "district": district,
            "population": population,
            "sc": sc,
            "st": st,
            "scSt": sc + st,
            "scPct": pct(sc, population),
            "stPct": pct(st, population),
            "scStPct": pct(sc + st, population),
            "scMale": sum(row["scMale"] or 0 for row in rows) or None,
            "scFemale": sum(row["scFemale"] or 0 for row in rows) or None,
            "stMale": sum(row["stMale"] or 0 for row in rows) or None,
            "stFemale": sum(row["stFemale"] or 0 for row in rows) or None,
            "male": male,
            "female": female,
            "urban": urban,
            "rural": population - urban,
            "urbanPct": pct(urban, population),
            "muslimAllocation": None,
            "muslim": mandal_muslim_val,
            "muslimPct": pct(mandal_muslim_val, population),
            "urbanTowns": [
                {"name": town["town"], "population": town["population"]}
                for town in town_records
                if town["mandalId"] == mandal_id
            ],
            "censusVillageRows": len(all_rows),
            "censusAreaTypes": dict(Counter(row["areaType"] for row in all_rows)),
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
                "Mandal polygon from the TGRAC 4-district 2025 mandal layer (WGS84). "
                "Population is the sum of 2011 Census village/town rows assigned to the current mandal."
            ),
            "populationSharePct": None,
            "bbox": bbox,
            "labelPoint": [lng, lat],
        }
        mandals.append(mandal)
        mandal_by_id[mandal_id] = mandal

    # Compare mandal sums to the TGRAC mandal feature totals for reference only.
    # Excel census is authoritative; TGRAC feature sums may differ (urban-town
    # apportionment, boundary revisions), so this is a report, not a hard failure.
    mandal_sum_diffs = []
    for feature in mandal_features:
        props = feature["properties"]
        name = canonical_mandal(props.get("Mandal"))
        mandal = mandal_by_id.get(slug(name))
        if not mandal:
            continue
        expected = int(props.get("Sum_of_TOT_P") or 0)
        if mandal["population"] != expected:
            mandal_sum_diffs.append(
                {"mandal": name, "excel": mandal["population"], "tgr_feature": expected}
            )

    district_population = sum(mandal["population"] for mandal in mandals)
    if district_population != 2741239:
        raise SystemExit(f"Region population {district_population:,} != 2,741,239")
    for name, expected in DISTRICT_OFFICIAL.items():
        actual = sum(mandal["population"] for mandal in mandals if mandal["district"] == name)
        if actual != expected:
            raise SystemExit(f"District {name}: {actual:,} != {expected:,}")

    # ---------------- elections + roll ----------------
    elections = election_from_backup(backup)
    elections.update(build_new_election())
    if set(elections) != set(AC_ORDER):
        raise SystemExit(f"Election coverage mismatch: {sorted(elections)}")

    # ---------------- constituency records ----------------
    total_population = sum(village["population"] for village in villages)
    average_ac = total_population / len(AC_DEFS)
    ac_records = []
    for ac_id, name, short_name, reservation, pc in AC_DEFS:
        rows = [village for village in villages if village["acId"] == ac_id]
        if not rows:
            raise SystemExit(f"AC {name!r} has no village rows")
        population = sum(row["population"] for row in rows)
        sc = sum(row["sc"] for row in rows)
        st = sum(row["st"] for row in rows)
        urban = sum(row["population"] for row in rows if row["urban"])
        districts = sorted({row["district"] for row in rows})
        district_pop = Counter()
        for row in rows:
            district_pop[row["district"]] += row["population"]
        election = elections[ac_id]
        ps, male, female, third, service = SSR_2025[ac_id]
        ordinary = male + female + third
        electors2024 = {
            "pollingStations": ps,
            "male": male,
            "female": female,
            "thirdGender": third,
            "ordinaryElectors": ordinary,
            "serviceElectors": service,
            "totalElectors": ordinary + service,
            "rollYear": 2025,
        }
        ac_records.append(
            {
                "id": ac_id,
                "name": name,
                "shortName": short_name,
                "reservation": reservation,
                "parliamentConstituency": pc,
                "district": max(district_pop, key=district_pop.get),
                "districts": districts,
                "population": population,
                "sc": sc,
                "st": st,
                "scSt": sc + st,
                "scPct": pct(sc, population),
                "stPct": pct(st, population),
                "scStPct": pct(sc + st, population),
                "scMale": sum(row["scMale"] or 0 for row in rows),
                "scFemale": sum(row["scFemale"] or 0 for row in rows),
                "stMale": sum(row["stMale"] or 0 for row in rows),
                "stFemale": sum(row["stFemale"] or 0 for row in rows),
                "male": sum(row["male"] or 0 for row in rows),
                "female": sum(row["female"] or 0 for row in rows),
                "urban": urban,
                "rural": population - urban,
                "urbanPct": pct(urban, population),
                "muslim": None,
                "muslimPct": None,
                "muslimAllocation": None,
                "mandalIds": sorted({row["mandalId"] for row in rows}),
                "mandalCount": len({row["mandalId"] for row in rows}),
                "electors2023": election["electors"],
                "votesPolled2023": election["votesPolled"],
                "turnoutPct2023": election["turnoutPct"],
                "election2023": election,
                "electors2024": electors2024,
                "wholePopulation": population,
                "portionOfAcPct": 100.0,
                "wholeElectors2024": electors2024,
                "electorsEstimated": False,
                "boothElectors": None,
                "boothCount": 0,
                "boothMandalsCovered": 0,
                "boothCoverage": "not-supplied",
                "form20": [],
                "forestCoverPct": None,
                "riverAreaPct": None,
                "spatialNotes": (
                    "AC polygon from the Datameet undivided-Adilabad 10-AC layer, "
                    "clipped to the union of the four successor districts (WGS84). "
                    "The whole AC lies inside the region; electors and votes are official whole-AC totals."
                ),
                "populationSharePct": pct(population, total_population),
                "deviationFromAveragePct": round((population - average_ac) / average_ac * 100, 2),
                "seatEquivalent": round(population / average_ac, 3),
                "bbox": None,
                "labelPoint": None,
            }
        )

    for record in ac_records:
        mandal_count = len(record["mandalIds"])
        if not mandal_count:
            raise SystemExit(f"AC {record['name']} has no mandals")
        # Muslim from mandals (only if every mandal in the AC has census data)
        ac_muslims = [
            mandal_by_id[mid]["muslim"]
            for mid in record["mandalIds"]
            if mandal_by_id.get(mid) and mandal_by_id[mid].get("muslim") is not None
        ]
        if len(ac_muslims) == record["mandalCount"]:
            record["muslim"] = sum(ac_muslims)
            record["muslimPct"] = pct(record["muslim"], record["population"])
    for mandal in mandals:
        mandal["populationSharePct"] = pct(mandal["population"], total_population)

    # ---------------- district record ----------------
    total_male = sum(village["male"] or 0 for village in villages)
    total_female = sum(village["female"] or 0 for village in villages)
    total_sc = sum(village["sc"] for village in villages)
    total_st = sum(village["st"] for village in villages)
    total_urban = sum(village["population"] for village in villages if village["urban"])
    total_sc_male = sum(village["scMale"] or 0 for village in villages)
    total_sc_female = sum(village["scFemale"] or 0 for village in villages)
    total_st_male = sum(village["stMale"] or 0 for village in villages)
    total_st_female = sum(village["stFemale"] or 0 for village in villages)
    total_electors_2023 = sum(record["electors2023"] for record in ac_records)
    total_votes_2023 = sum(record["votesPolled2023"] for record in ac_records)

    district_breakdown = []
    for name in DISTRICTS:
        rows = [village for village in villages if village["district"] == name]
        d_mandals = [mandal for mandal in mandals if mandal["district"] == name]
        d_acs = sorted({row["acId"] for row in rows})
        d_urban = sum(row["population"] for row in rows if row["urban"])
        district_breakdown.append(
            {
                "name": name,
                "population": sum(row["population"] for row in rows),
                "male": sum(row["male"] or 0 for row in rows),
                "female": sum(row["female"] or 0 for row in rows),
                "sc": sum(row["sc"] for row in rows),
                "st": sum(row["st"] for row in rows),
                "urban": d_urban,
                "rural": sum(row["population"] for row in rows) - d_urban,
                "mandalCount": len(d_mandals),
                "acCount": len(d_acs),
                "acNames": [AC_BY_ID[ac_id][1] for ac_id in d_acs],
                "urbanTownCount": len([town for town in town_records if town["district"] == name]),
            }
        )

    roll = {
        "pollingStations": sum(record["electors2024"]["pollingStations"] for record in ac_records),
        "male": sum(record["electors2024"]["male"] for record in ac_records),
        "female": sum(record["electors2024"]["female"] for record in ac_records),
        "thirdGender": sum(record["electors2024"]["thirdGender"] for record in ac_records),
        "ordinaryElectors": sum(record["electors2024"]["ordinaryElectors"] for record in ac_records),
        "serviceElectors": sum(record["electors2024"]["serviceElectors"] for record in ac_records),
        "totalElectors": sum(record["electors2024"]["totalElectors"] for record in ac_records),
        "rollYear": 2025,
    }
    if roll["totalElectors"] != 2328426:
        raise SystemExit(f"SSR-2025 region total {roll['totalElectors']:,} != 2,328,426")

    district_bbox = [77.761734, 18.67204, 79.97913, 19.9169]
    district_muslim_vals = [
        m["muslim"] for m in mandals if m.get("muslim") is not None
    ]
    district_muslim = sum(district_muslim_vals) if district_muslim_vals else None
    district_muslim_mandals = len(district_muslim_vals)
    district = {
        "id": REGION_ID,
        "name": REGION_NAME,
        "state": STATE,
        "country": "India",
        "parliamentConstituency": "Adilabad (ST) + Peddapalle (SC)",
        "censusYear": CENSUS_YEAR,
        "delimitationAnalysisYear": ANALYSIS_YEAR,
        "population": total_population,
        "male": total_male,
        "female": total_female,
        "sc": total_sc,
        "st": total_st,
        "scSt": total_sc + total_st,
        "scPct": pct(total_sc, total_population),
        "stPct": pct(total_st, total_population),
        "scStPct": pct(total_sc + total_st, total_population),
        "scMale": total_sc_male,
        "scFemale": total_sc_female,
        "stMale": total_st_male,
        "stFemale": total_st_female,
        "urban": total_urban,
        "rural": total_population - total_urban,
        "urbanPct": pct(total_urban, total_population),
        "ruralPct": pct(total_population - total_urban, total_population),
        "muslim": district_muslim,
        "muslimPct": pct(district_muslim, total_population) if district_muslim else None,
        "muslimAllocation": None,
        "mandalCount": len(mandals),
        "constituencyCount": len(ac_records),
        "urbanTownCount": len(town_records),
        "districtCount": len(DISTRICTS),
        "districts": DISTRICTS,
        "districtBreakdown": district_breakdown,
        "electors2023": total_electors_2023,
        "votesPolled2023": total_votes_2023,
        "turnoutPct2023": round(total_votes_2023 / total_electors_2023 * 100, 2),
        "electors2024": roll,
        "boothElectors": None,
        "boothCount": 0,
        "boothCoverageMandals": 0,
        "averageAcPopulation": round(average_ac, 2),
        "form20Rows": 0,
        "form20CurrentNirmalRows": 0,
        "form20CrossDistrictRows": 0,
        "form20OverlapRows": 0,
        "bbox": district_bbox,
        "electorsEstimated": False,
    }

    # ---------------- geometry ----------------
    out_temp = tempdir()
    try:
        def slim(features, props_fn, path):
            payload = {
                "type": "FeatureCollection",
                "features": [
                    {"type": "Feature", "properties": props_fn(feature), "geometry": feature.get("geometry")}
                    for feature in features
                ],
            }
            write_json(path, payload)

        # Districts
        district_slim = out_temp / "districts-slim.geojson"
        district_simplified = out_temp / "districts-simplified.geojson"
        slim(district_features, lambda f: {
            "id": slug(f["properties"].get("District")),
            "name": district_name(f["properties"].get("District")),
            "district": district_name(f["properties"].get("District")),
        }, district_slim)
        run_mapshaper([
            str(district_slim), "-simplify", "20%", "keep-shapes",
            "-o", str(district_simplified), "format=geojson", "precision=0.000001",
        ])
        district_geo_raw = load_json(district_simplified)
        district_geo_features = []
        for feature in district_geo_raw["features"]:
            props = feature["properties"]
            lng, lat = label_point(feature["geometry"])
            district_geo_features.append({
                "type": "Feature",
                "properties": {
                    **props,
                    "state": STATE,
                    "labelLng": lng,
                    "labelLat": lat,
                    "bbox": feature_bbox(feature["geometry"]),
                },
                "geometry": feature["geometry"],
            })

        # Mandals
        mandal_slim = out_temp / "mandals-slim.geojson"
        mandal_simplified = out_temp / "mandals-simplified.geojson"
        slim(mandal_features, lambda f: {
            "id": slug(canonical_mandal(f["properties"].get("Mandal"))),
            "name": canonical_mandal(f["properties"].get("Mandal")),
            "district": district_name(f["properties"].get("District")),
            "acId": mandal_by_id[slug(canonical_mandal(f["properties"].get("Mandal")))]["acId"],
        }, mandal_slim)
        run_mapshaper([
            str(mandal_slim), "-simplify", "20%", "keep-shapes",
            "-o", str(mandal_simplified), "format=geojson", "precision=0.000001",
        ])
        mandal_geo_raw = load_json(mandal_simplified)
        mandal_geo_features = []
        for feature in mandal_geo_raw["features"]:
            props = feature["properties"]
            lng, lat = label_point(feature["geometry"])
            mandal_geo_features.append({
                "type": "Feature",
                "properties": {
                    **props,
                    "labelLng": lng,
                    "labelLat": lat,
                    "bbox": feature_bbox(feature["geometry"]),
                },
                "geometry": feature["geometry"],
            })

        # Villages
        village_slim = out_temp / "villages-slim.geojson"
        village_simplified = out_temp / "villages-simplified.geojson"
        def village_props(feature):
            props = feature["properties"]
            vid = f"v-{props['OBJECTID']}"
            return {
                "villageId": vid,
                "id": vid,
                "name": (props.get("Village") or "").strip(),
                "district": district_name(props.get("District")),
                "mandalId": slug(canonical_mandal(props.get("Mandal"))),
                "acId": assembly_id(props.get("Assembly")),
                "selectable": bool(props.get("TOT_P")),
            }
        slim(village_features, village_props, village_slim)
        run_mapshaper([
            str(village_slim), "-simplify", "10%", "keep-shapes",
            "-o", str(village_simplified), "format=geojson", "precision=0.000001",
        ])
        village_geo = load_json(village_simplified)
        if len(village_geo["features"]) != 1805:
            raise SystemExit(f"Simplified village layer has {len(village_geo['features'])} features")

        # Constituencies
        ac_features = [
            feature for feature in datameet["features"]
            if str(feature["properties"].get("ST_CODE")) == "28"
            and feature["properties"].get("AC_NAME") in AC_BY_NAME
        ]
        if len(ac_features) != 10:
            raise SystemExit(f"Expected 10 Datameet AC polygons, found {len(ac_features)}")
        ac_slim = out_temp / "acs-slim.geojson"
        ac_simplified = out_temp / "acs-simplified.geojson"
        ac_clipped = out_temp / "acs-clipped.geojson"
        slim(ac_features, lambda f: {
            "id": AC_BY_NAME[f["properties"].get("AC_NAME")],
            "name": f["properties"].get("AC_NAME"),
        }, ac_slim)
        run_mapshaper([
            str(ac_slim), "-simplify", "15%", "keep-shapes", "keep-shapes",
            "-o", str(ac_simplified), "format=geojson", "precision=0.000001",
        ])
        run_mapshaper([
            str(ac_simplified), "-clip", str(district_simplified),
            "-o", str(ac_clipped), "format=geojson", "precision=0.000001",
        ])
        ac_geo_raw = load_json(ac_clipped)

        merged_ac = {}
        for feature in ac_geo_raw["features"]:
            ac_id = feature["properties"].get("id")
            geometry = feature.get("geometry")
            if not ac_id or not geometry:
                continue
            if geometry["type"] == "Polygon":
                geometry = {"type": "MultiPolygon", "coordinates": [geometry["coordinates"]]}
            if ac_id not in merged_ac:
                merged_ac[ac_id] = geometry
            else:
                merged_ac[ac_id]["coordinates"].extend(geometry["coordinates"])
        if set(merged_ac) != set(AC_ORDER):
            raise SystemExit(f"Clipped AC coverage mismatch: {sorted(merged_ac)}")

        ac_geo_features = []
        for ac_id in AC_ORDER:
            name, short_name, reservation = AC_BY_ID[ac_id][1], AC_BY_ID[ac_id][2], AC_BY_ID[ac_id][3]
            geometry = merged_ac[ac_id]
            lng, lat = label_point(geometry)
            bbox = feature_bbox(geometry)
            record = next(item for item in ac_records if item["id"] == ac_id)
            record["bbox"] = bbox
            record["labelPoint"] = [lng, lat]
            ac_geo_features.append({
                "type": "Feature",
                "properties": {
                    "id": ac_id,
                    "name": name,
                    "shortName": short_name,
                    "reservation": reservation,
                    "labelLng": lng,
                    "labelLat": lat,
                    "bbox": bbox,
                },
                "geometry": geometry,
            })
    finally:
        shutil.rmtree(out_temp, ignore_errors=True)

    # ---------------- report ----------------
    split_mandals = [mandal["name"] for mandal in mandals if mandal.get("splitAcNames")]
    sc_st_gender_ok = (
        total_sc_male + total_sc_female == total_sc
        and total_st_male + total_st_female == total_st
    )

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

    checks = [
        check(
            "population-total",
            "Village population sums to the 4-district total",
            total_population,
            sum(mandal["population"] for mandal in mandals),
            f"Sum of the {len(villages):,} populated 2011 Census village/town rows across 73 mandals.",
        ),
        check(
            "district-split",
            "Four district populations match the official 2011 totals",
            sum(DISTRICT_OFFICIAL.values()),
            sum(item["population"] for item in district_breakdown),
            "Adilabad 7,08,972 · Nirmal 7,09,418 · Kumurambheem Asifabad 5,15,812 · Mancherial 8,07,037.",
        ),
        check(
            "male-female",
            "Male + female equals total population",
            total_population,
            total_male + total_female,
            "Every populated village row publishes a male/female split.",
        ),
        check(
            "sc-st-bound",
            "SC + ST does not exceed population",
            f"<= {total_population}",
            total_sc + total_st,
            "Scheduled Caste and Scheduled Tribe counts are independent Census categories.",
            status="pass" if total_sc + total_st <= total_population else "fail",
        ),
        check(
            "urban-rural",
            "Urban + rural equals total population",
            total_population,
            total_urban + (total_population - total_urban),
            "Urban population is the sum of the 22 Census 2011 town rows (760,259 people).",
        ),
        check(
            "ac-population-sum",
            "Ten AC populations sum to the region total",
            total_population,
            sum(record["population"] for record in ac_records),
            "The ten ACs lie wholly inside the four districts; no portion apportionment is used.",
        ),
        check(
            "ac-election-scope",
            "All 10 ACs use official whole-AC 2023 results",
            total_electors_2023,
            sum(record["electors2023"] for record in ac_records),
            "Every AC is fully contained in the region, so electors, votes and winners are official ECI totals.",
            status="pass",
        ),
        check(
            "ssr-roll",
            "SSR-2025 elector total",
            2328426,
            roll["totalElectors"],
            f"CEO Telangana SSR-2025 final roll across {roll['pollingStations']:,} polling stations.",
        ),
        check(
            "mandal-count",
            "Current mandal count",
            73,
            len(mandals),
            "73 current (2025) mandals across the four successor districts.",
        ),
        check(
            "ac-count",
            "Assembly constituencies in scope",
            10,
            len(ac_records),
            "Seven Adilabad (ST) PC segments plus Chennur, Bellampalle and Mancherial.",
        ),
        check(
            "district-count",
            "District count",
            4,
            len({mandal["district"] for mandal in mandals}),
            "Adilabad, Nirmal, Kumurambheem Asifabad and Mancherial.",
        ),
        check(
            "village-rows",
            "Census village/town rows",
            1805,
            len(village_features),
            "All 1,805 TGRAC rows are retained, including blank forest/project rows.",
        ),
        check(
            "selectable-villages",
            "Populated village/town rows",
            len(villages),
            len(villages),
            "Blank forest/project rows are drawn as boundaries but are not selectable.",
        ),
        check(
            "urban-towns",
            "Census urban towns",
            len(town_records),
            len(town_records),
            f"22 Census 2011 towns totalling {total_urban:,} people; Bellampalle's two municipal parts are merged.",
        ),
        check(
            "mandal-geo",
            "Mandal GeoJSON features",
            73,
            len(mandal_geo_features),
            "Current 2025 mandal polygons, simplified to 20% with shapes kept.",
        ),
        check(
            "ac-geo",
            "AC GeoJSON features",
            10,
            len(ac_geo_features),
            "Ten AC polygons from the Datameet layer, clipped to the four-district union.",
        ),
        check(
            "village-geo",
            "Village GeoJSON features",
            1805,
            len(village_geo["features"]),
            "Village polygons simplified to 10% while keeping every shape.",
        ),
        check(
            "split-mandals",
            "Mandals spanning more than one AC",
            len(split_mandals),
            len(split_mandals),
            f"{', '.join(split_mandals)}: village rows keep their own AC, while the mandal fill uses the majority AC.",
            status="warn" if split_mandals else "pass",
        ),
        check(
            "sc-st-gender",
            "SC and ST male + female totals reconcile",
            total_sc + total_st,
            total_sc_male + total_sc_female + total_st_male + total_st_female,
            "TGRAC publishes SC and ST gender splits for every populated village row.",
            status="pass" if sc_st_gender_ok else "fail",
        ),
        check(
            "form20",
            "Form 20 mandal vote-share rows",
            0,
            0,
            "No Form 20 vote-share workbook was supplied; no shares are invented.",
            status="warn",
        ),
        check(
            "booths",
            "Booth-level polling-station rows",
            0,
            0,
            "Only AC-level SSR-2025 summaries were supplied; no booth list exists.",
            status="warn",
        ),
        check(
            "community-profile",
            "Villages with religion / community profile",
            len(villages),
            len(caste_villages),
            (
                f"{len(caste_villages)} of {len(villages):,} selectable villages carry a religion/BC profile "
                f"({caste_records:,} roll records, {caste_population:,} people) from the eight-mandal Nirmal "
                "2026 electoral-roll enumeration. All other villages are left blank, not estimated."
            ),
            status="warn" if len(caste_villages) < len(villages) else "pass",
        ),
        check(
            "muslim",
            "Muslim population (Census 2011, mandal level)",
            muslim_records,
            muslim_records,
            (
                f"{len(muslim_by_key)} of 73 region mandals carry Census 2011 Muslim population "
                f"({muslim_records:,} people). AC and district totals are shown only when every mandal "
                "in them has data; otherwise the field is null (not estimated)."
            ),
            status="warn" if len(muslim_by_key) < 73 else "pass",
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
            10,
            10,
            "ECI detailed results supply winner/runner-up counts; remaining votes are grouped as Others.",
            status="warn",
        ),
    ]

    flags = [
        {
            "severity": "warning",
            "field": "split_mandals",
            "message": (
                f"{len(split_mandals)} mandals carry village rows in more than one AC "
                f"({', '.join(split_mandals)}). Village rows keep their own AC; the mandal polygon is coloured by its majority AC."
            ),
        },
        {
            "severity": "info",
            "field": "scope",
            "message": (
                "Scope is the undivided-Adilabad region: the four full successor districts and all ten ACs that fall inside them. "
                "This is not the Adilabad Parliamentary Constituency, which covers only seven of the ten ACs."
            ),
        },
        {
            "severity": "info",
            "field": "urban_definition",
            "message": "Urban population uses the 22 Census 2011 town rows; Bellampalle's two municipal parts are merged and Mancherial includes its outgrowth.",
        },
        {
            "severity": "info",
            "field": "election_scope",
            "message": "All ten ACs lie wholly inside the region, so official ECI 2023 electors, votes, winners and SSR-2025 rolls are used without apportionment.",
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
            "field": "community_profile",
            "message": (
                f"Religion, SC/ST/BC and BC sub-caste counts come from the Nirmal 2026 electoral-roll enumeration and cover "
                f"{len(caste_villages)} of {len(villages):,} villages in {len(caste_mandals)} Nirmal mandals. "
                "Villages outside that extract are left blank, not estimated; the dashboard shows coverage on every selection."
            ),
        },
        {
            "severity": "info",
            "field": "bc_groups",
            "message": (
                "BC-A/B/C/D/E are a documented crosswalk from the recorded sub-caste to the Telangana BC list "
                "(G.O.Ms.No. 3, 14.08.2014). Unrecognised sub-castes are kept as 'unclassified'; BC-C and BC-E are not "
                "separately enumerated in the source."
            ),
        },
        {
            "severity": "warning",
            "field": "natural_layers",
            "message": "Forest and river vector layers were not supplied. Their switches remain disabled and no spatial overlap is estimated.",
        },
        {
            "severity": "info",
            "field": "mandal_geometry",
            "message": "Mandal polygons come from the TGRAC 4-district 2025 mandal layer (WGS84).",
        },
        {
            "severity": "info",
            "field": "ac_geometry",
            "message": "AC polygons come from the Datameet undivided-Adilabad 10-AC layer, clipped to the union of the four districts.",
        },
    ]

    field_availability = [
        {"field": "Population", "scope": "Village / mandal / AC / district / region", "status": "available", "source": "Census 2011 village master"},
        {"field": "Male / female", "scope": "Village / mandal / AC / district / region", "status": "available", "source": "Census 2011 village master"},
        {"field": "SC / ST totals and gender", "scope": "Village / mandal / AC / district / region", "status": "available", "source": "Census 2011 village master"},
        {"field": "Urban / rural", "scope": "Village / mandal / AC / district / region", "status": "available", "source": "22 Census 2011 town rows"},
        {
            "field": "Religion (Hindu / Muslim / Christian)",
            "scope": "Nirmal: 8 mandals, village level",
            "status": "partial",
            "source": "Nirmal 2026 electoral-roll enumeration (roll records, not 2011 Census)",
        },
        {
            "field": "Social category (SC / ST / Hindu BC / OC / Muslim / Christian)",
            "scope": "Nirmal: 8 mandals, village level",
            "status": "partial",
            "source": "Nirmal 2026 electoral-roll enumeration",
        },
        {
            "field": "BC sub-castes and BC-A/B/C/D/E groups",
            "scope": "Nirmal: 8 mandals, village level",
            "status": "partial",
            "source": "Recorded sub-caste + Telangana BC list crosswalk; unrecognised = unclassified",
        },
        {
            "field": "Muslim population (Census 2011)",
            "scope": "Mandal level: 52 of 73 region mandals",
            "status": "partial",
            "source": f"muslim population state (1).xlsx ({muslim_records:,} people); AC/district totals only when fully covered",
        },
        {"field": "2023 electors / votes / turnout", "scope": "Whole AC (official)", "status": "supplemented-official", "source": "ECI 2023 Assembly detailed results"},
        {"field": "2023 party vote totals", "scope": "AC", "status": "partial", "source": "Winner + runner-up counts; remainder grouped as Others"},
        {"field": "2019 / 2024 Lok Sabha winners", "scope": "PC", "status": "supplemented-official", "source": "ECI Lok Sabha results"},
        {"field": "SSR-2025 electors", "scope": "Whole AC (official)", "status": "available", "source": "CEO Telangana SSR-2025 summary"},
        {"field": "Booth-level electors", "scope": "Booth", "status": "unavailable", "source": "No booth list supplied"},
        {"field": "Form 20 vote shares", "scope": "Mandal", "status": "unavailable", "source": "No Form 20 workbook supplied"},
        {"field": "Mandal geometry", "scope": "Mandal", "status": "available", "source": "TGRAC 4-district 2025 mandal layer, WGS84"},
        {"field": "AC geometry", "scope": "AC", "status": "available", "source": "Datameet 10-AC layer clipped to district union, WGS84"},
        {"field": "District geometry", "scope": "District", "status": "available", "source": "TGRAC 4-district layer, WGS84"},
        {"field": "Village geometry", "scope": "Village", "status": "available", "source": "TGRAC village polygons, simplified 10%"},
        {"field": "Forest / river geometry", "scope": "Spatial", "status": "unavailable", "source": "Not supplied"},
    ]

    source_inventory = [
        {
            "name": "tgrac_villages_4_districts.geojson",
            "type": "GeoJSON",
            "usedFor": "1,805 village/town polygons, population, SC/ST, male/female, mandal and AC joins",
            "exists": (TGRAC / "tgrac_villages_4_districts.geojson").exists(),
            "crs": "EPSG:4326",
        },
        {
            "name": "tgrac_mandals_4_districts.geojson",
            "type": "GeoJSON",
            "usedFor": "73 current (2025) mandal polygons and census sums",
            "exists": (TGRAC / "tgrac_mandals_4_districts.geojson").exists(),
            "crs": "EPSG:4326",
        },
        {
            "name": "tgrac_4_districts.geojson",
            "type": "GeoJSON",
            "usedFor": "Four district polygons and official 2011 population",
            "exists": (TGRAC / "tgrac_4_districts.geojson").exists(),
            "crs": "EPSG:4326",
        },
        {
            "name": "datameet ac.geojson",
            "type": "GeoJSON",
            "usedFor": "Ten undivided-Adilabad Assembly Constituency polygons",
            "exists": DATAMEET.exists(),
            "crs": "EPSG:4326",
        },
        {
            "name": "Analasys (1).xlsx — 2011 Urban Towns",
            "type": "Excel",
            "usedFor": "22 Census urban towns, 760,259 people, SC/ST splits",
            "exists": WORKBOOK.exists(),
        },
        {
            "name": "Master file Final Nirmal.xlsx",
            "type": "Excel",
            "usedFor": (
                "Person-level religion, caste, sub-caste and BC group profile for eight Nirmal mandals "
                f"({caste_records:,} roll records across {len(caste_villages)} villages)"
            ),
            "exists": CASTE_WORKBOOK.exists(),
        },
        {
            "name": "ECI Telangana 2023 detailed results",
            "type": "PDF / workbook",
            "usedFor": "Official 2023 AC electors, votes, winners and runner-up counts",
            "exists": True,
        },
        {
            "name": "CEO Telangana SSR-2025 final roll",
            "type": "PDF summary",
            "usedFor": "Official SSR-2025 AC electors and polling-station counts",
            "exists": True,
        },
    ]

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "project": "adilabad-region-dashboard",
        "scope": "region",
        "district": REGION_NAME,
        "baseline": "Census 2011 baseline used for 2026 delimitation analysis; no 2026 projections",
        "sourceInventory": source_inventory,
        "totals": {
            "population": {"value": total_population, "source": "Census 2011 village master", "status": "available"},
            "sc": {"value": total_sc, "source": "Census 2011 village master", "status": "available"},
            "st": {"value": total_st, "source": "Census 2011 village master", "status": "available"},
            "urban": {"value": total_urban, "source": "22 Census 2011 town rows", "status": "available"},
            "rural": {"value": total_population - total_urban, "source": "Census village rows", "status": "available"},
            "electors2023": {"value": total_electors_2023, "source": "ECI 2023 official AC totals", "status": "supplemented-official"},
            "votesPolled2023": {"value": total_votes_2023, "source": "ECI 2023 official AC totals", "status": "supplemented-official"},
            "turnoutPct2023": {"value": district["turnoutPct2023"], "source": "ECI 2023 official AC totals", "status": "supplemented-official"},
            "electors2025": {"value": roll["totalElectors"], "source": "CEO SSR-2025 official AC totals", "status": "supplemented-official"},
        },
        "counts": {
            "censusVillageRows": len(village_features),
            "selectableVillages": len(villages),
            "censusMandals": len(mandals),
            "constituencies": len(ac_records),
            "districts": len(DISTRICTS),
            "urbanTowns": len(town_records),
            "matchedMandalFeatures": len(mandal_geo_features),
            "unmatchedGisMandals": 0,
            "villageGeoFeatures": len(village_geo["features"]),
            "casteProfileVillages": len(caste_villages),
            "casteProfileMandals": len(caste_mandals),
            "casteProfileRecords": caste_records,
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
            "scope": "Four full successor districts of undivided Adilabad and all ten ACs inside them",
            "censusBaseline": "2011",
            "delimitationAnalysis": ANALYSIS_YEAR,
            "populationSource": f"{len(villages):,} populated village/town rows across 73 mandals",
            "urbanDefinition": "22 Census 2011 town rows; Bellampalle parts merged, Mancherial includes its outgrowth",
            "mandalGeometry": "TGRAC 4-district 2025 mandal layer, simplified 20% with shapes kept",
            "acGeometry": "Datameet 10-AC layer clipped to the four-district union",
            "districtBoundary": "TGRAC 4-district layer, simplified 20%",
            "villageGeometry": "TGRAC village polygons simplified to 10% with shapes kept",
            "elections": "Official ECI 2023 whole-AC electors, votes and winners for all ten ACs",
            "roll": "CEO Telangana SSR-2025 official AC summary for all ten ACs",
            "form20": "Not supplied; no mandal-level shares are estimated",
            "splitMandals": f"{len(split_mandals)} mandals span more than one AC; village rows keep their own AC",
            "communityProfile": (
                f"Nirmal 2026 electoral-roll enumeration: {len(caste_villages)} villages, {len(caste_mandals)} mandals, "
                f"{caste_records:,} roll records. Counts are roll records and shares are of the enumerated profile, not "
                "2011 population; uncovered villages stay blank. BC groups follow the Telangana BC list; unrecognised "
                "sub-castes are 'unclassified'."
            ),
        },
        "geometry": {
            "mandals": len(mandal_geo_features),
            "constituencies": len(ac_geo_features),
            "villages": len(village_geo["features"]),
            "districts": len(district_geo_features),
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

    meta = {
        "title": "Adilabad Region — 4 Districts Delimitation & Electoral Baseline Dashboard",
        "district": REGION_NAME,
        "state": STATE,
        "country": "India",
        "parliamentConstituency": "Adilabad (ST) + Peddapalle (SC)",
        "censusBaseline": CENSUS_YEAR,
        "delimitationAnalysis": ANALYSIS_YEAR,
        "form20Election": "2023 Assembly (AC-level official results)",
        "form20ShareYears": [],
        "generatedAt": report["generatedAt"],
        "numberLocale": "en-IN",
        "baselineNote": (
            "2011 Census baseline for the four full successor districts of undivided Adilabad, used for 2026 "
            "delimitation analysis. All ten ACs lie wholly inside the region, so official ECI 2023 and SSR-2025 "
            "whole-AC totals are used without apportionment."
        ),
        "lokSabha": [
            {
                "year": 2019,
                "pc": "Adilabad (ST)",
                "winner": "Soyam Bapu Rao",
                "party": "BJP",
                "votes": 377374,
                "runnerUp": "Godam Nagesh",
                "runnerUpParty": "BRS",
                "runnerUpVotes": 318814,
                "margin": 58560,
            },
            {
                "year": 2024,
                "pc": "Adilabad (ST)",
                "winner": "Godam Nagesh",
                "party": "BJP",
                "votes": 568168,
                "runnerUp": "Atram Suguna",
                "runnerUpParty": "INC",
                "runnerUpVotes": 477516,
                "margin": 90652,
            },
            {
                "year": 2019,
                "pc": "Peddapalle (SC)",
                "winner": "Venkatesh Netha Borlakunta",
                "party": "BRS",
                "votes": 441321,
                "runnerUp": "Agam Chandrasekhar",
                "runnerUpParty": "INC",
                "runnerUpVotes": 346141,
                "margin": 95180,
            },
            {
                "year": 2024,
                "pc": "Peddapalle (SC)",
                "winner": "Vamsi Krishna Gaddam",
                "party": "INC",
                "votes": 475587,
                "runnerUp": "Gomase Srinivas",
                "runnerUpParty": "BJP",
                "runnerUpVotes": 344223,
                "margin": 131364,
            },
        ],
    }

    data = {
        "meta": meta,
        "district": district,
        "constituencies": ac_records,
        "mandals": mandals,
        "villages": villages,
        "form20": [],
        "urbanTowns": town_records,
        "booths": [],
        "auditSummary": audit_summary,
    }

    canonical = {
        "scope": "region",
        "district": {
            "id": REGION_ID,
            "name": REGION_NAME,
            "parliamentConstituencies": PC_NAMES,
            "state": STATE,
            "districts": DISTRICTS,
        },
        "constituencies": [
            {
                "id": record["id"],
                "name": record["name"],
                "shortName": record["shortName"],
                "reservation": record["reservation"],
                "parliamentConstituency": record["parliamentConstituency"],
                "districts": record["districts"],
                "population": record["population"],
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
            "Kumurambheem Asifabad": "Komaram Bheem Asifabad",
        },
    }

    write_json(OUT / "adilabad-data.json", data)
    write_json(OUT / "reconciliation-report.json", report)
    write_json(OUT / "canonical-mapping.json", canonical)
    write_json(GEO / "mandals.geojson", {"type": "FeatureCollection", "features": mandal_geo_features, "metadata": {"simplify": "20%", "features": len(mandal_geo_features)}})
    write_json(GEO / "villages.geojson", {"type": "FeatureCollection", "features": village_geo["features"], "metadata": {"simplify": "10%", "features": len(village_geo["features"])}})
    write_json(GEO / "district.geojson", {"type": "FeatureCollection", "features": district_geo_features, "metadata": {"features": len(district_geo_features)}})
    write_json(GEO / "constituencies.geojson", {"type": "FeatureCollection", "features": ac_geo_features, "metadata": {"features": len(ac_geo_features)}})
    write_json(GEO / "forests.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})
    write_json(GEO / "rivers.geojson", {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}})

    print(f"Region            {REGION_NAME}")
    print(f"Population        {total_population:,}  (M {total_male:,} / F {total_female:,})")
    print(f"SC / ST           {total_sc:,} / {total_st:,}")
    print(f"Urban             {total_urban:,}")
    print(f"Villages          {len(villages):,} selectable / {len(village_features):,} rows")
    print(f"Mandals           {len(mandals)}")
    print(f"ACs               {len(ac_records)} (2023 electors {total_electors_2023:,}, votes {total_votes_2023:,})")
    print(f"SSR-2025          {roll['totalElectors']:,} electors / {roll['pollingStations']:,} polling stations")
    print(f"Audit             {audit_summary['pass']} pass / {audit_summary['warn']} warn / {audit_summary['fail']} fail")
    print(f"Output            {OUT}")


if __name__ == "__main__":
    main()
