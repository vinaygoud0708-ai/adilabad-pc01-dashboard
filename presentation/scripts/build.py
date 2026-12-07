"""Build the corrected Adilabad-region dataset from the raw source files.

Inputs (all in the person's "Adilabad&Nirmal all files" folder):
  Telangana_2011_Census_Reorg_Complete_v2.xlsx  Village_PCA_2011  -> village frame (Census 2011 PCA)
  tgrac_villages_4_districts.geojson                               -> village polygons, current mandal
  tgrac_mandals_4_districts.geojson / tgrac_4_districts.geojson    -> mandal / district polygons
  muslim population state (1).xlsx                                 -> Census 2011 Muslim pop (district x 2011 tahsil)
  eci_2023_telangana_results.pdf (parsed to eci2023.json)          -> ECI 2023 Form-21 detailed results
  Electors_Summary_SSR-2025_Final_Rolls.pdf                        -> SSR-2025 AC summary
  existing repo adilabad-data.json casteProfile                    -> Nirmal roll caste profile (re-keyed)
"""
import json, re, collections, math, sys
import pandas as pd
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

import os
HERE = os.path.dirname(os.path.abspath(__file__))
# Folder holding the raw files ("Adilabad&Nirmal all files"); override with ADILABAD_RAW.
B = os.environ.get('ADILABAD_RAW', '/mnt/user-data/uploads/Adilabad&Nirmal all files').rstrip('/') + '/'
# The previous dashboard's dataset, used only to list what changed.
OLD = os.path.join(HERE, '..', '..', 'src', 'data', 'adilabad-data.json')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'src', 'data')
os.makedirs(OUT, exist_ok=True)

issues = []  # every correction applied, with evidence
def issue(cat, sev, where, found, fixed, evidence):
    issues.append(dict(category=cat, severity=sev, where=where, found=found, fixed=fixed, evidence=evidence))

def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

# ---------------------------------------------------------------- reference tables
AC_LIST = [  # ECI no, id, name, reservation, PC
    (1, 'sirpur', 'Sirpur', 'GEN', 'Adilabad (ST)'),
    (2, 'chennur-sc', 'Chennur (SC)', 'SC', 'Peddapalle (SC)'),
    (3, 'bellampalle-sc', 'Bellampalle (SC)', 'SC', 'Peddapalle (SC)'),
    (4, 'mancherial', 'Mancherial', 'GEN', 'Peddapalle (SC)'),
    (5, 'asifabad-st', 'Asifabad (ST)', 'ST', 'Adilabad (ST)'),
    (6, 'khanapur-st', 'Khanapur (ST)', 'ST', 'Adilabad (ST)'),
    (7, 'adilabad', 'Adilabad', 'GEN', 'Adilabad (ST)'),
    (8, 'boath-st', 'Boath (ST)', 'ST', 'Adilabad (ST)'),
    (9, 'nirmal', 'Nirmal', 'GEN', 'Adilabad (ST)'),
    (10, 'mudhole', 'Mudhole', 'GEN', 'Adilabad (ST)'),
]
AC_BY_KEY = {re.sub(r'\s*\((SC|ST)\)', '', n).upper().replace('BELLAMPALLI', 'BELLAMPALLE'): i for _, i, n, _, _ in AC_LIST}
def ac_key(s):
    return AC_BY_KEY.get(re.sub(r'\s*\((SC|ST)\)', '', str(s)).upper().replace('BELLAMPALLI', 'BELLAMPALLE').replace(' ASSEMBLY', '').strip())

DISTRICT_NAME = {'Kumuram Bheem Asifabad': 'Kumurambheem Asifabad'}
MANDAL_DISPLAY = {'Narsapur_G': 'Narsapur (G)', 'Sirpur_T': 'Sirpur (T)', 'Sirpur_U': 'Sirpur (U)', 'Dastuarabad': 'Dasturabad'}

# SSR-2025 (CEO Telangana, final roll published 06.01.2025) - typed from the PDF, checked below
SSR = {  # ps, male, female, tg, ordinary, service, total
    1: (320, 115323, 115811, 16, 231150, 305, 231455), 5: (358, 113815, 115813, 16, 229644, 121, 229765),
    2: (230, 96964, 99049, 7, 196020, 141, 196161), 3: (227, 88109, 90286, 13, 178408, 178, 178586),
    4: (290, 139306, 142421, 26, 281753, 365, 282118), 7: (292, 121050, 126805, 6, 247861, 248, 248109),
    8: (303, 103554, 110453, 2, 214009, 579, 214588), 6: (308, 111157, 116549, 14, 227720, 431, 228151),
    9: (306, 123088, 137730, 21, 260839, 248, 261087), 10: (311, 125148, 132948, 17, 258113, 293, 258406),
}
import pdfplumber
ssr_txt = ''.join((p.extract_text() or '') for p in pdfplumber.open(B + 'adilabad_data/raw/Electors_Summary_SSR-2025_Final_Rolls.pdf').pages[:1])
for no, t in SSR.items():
    assert t[1] + t[2] + t[3] == t[4] and t[4] + t[5] == t[6], no
    ind = lambda n: f"{n:,}" if n < 1000 else re.sub(r'(\d)(?=(\d\d)+\d{3}$)', r'\1,', str(n)) if False else None
    # Indian grouping, e.g. 2,31,455
    def indg(n):
        s = str(n)
        if len(s) <= 3: return s
        head, tail = s[:-3], s[-3:]
        head = re.sub(r'(\d)(?=(\d\d)+$)', r'\1,', head)
        return head + ',' + tail
    assert indg(t[6]) in ssr_txt, (no, indg(t[6]))

# ---------------------------------------------------------------- village frame
v2 = pd.read_excel(B + 'Telangana_2011_Census_Reorg_Complete_v2.xlsx', sheet_name='Village_PCA_2011',
                   dtype={'census_2011_code': str, 'lgd_code': str})
fr = v2[v2.old_district == 'Adilabad'].copy().reset_index(drop=True)
assert len(fr) == 1749 and fr.TOT_P.sum() == 2741239

g = json.load(open(B + 'adilabad_data/villages_in_depth/raw/tgrac_villages_4_districts.geojson'))
feat_by_code = {}
nocode = []
for f in g['features']:
    c = f['properties'].get('Census_2011_Code')
    c = str(c).strip() if c not in (None, '') else None
    if c: feat_by_code[c] = f
    else: nocode.append(f)

# Delimitation Order 2008: every AC is a set of whole 2011 tahsils. Derive tahsil -> AC from the
# TGRAC per-village Assembly attribute by majority, then flag the villages that break it.
fr['tg_ac'] = fr.census_2011_code.map(lambda c: ac_key(feat_by_code[c]['properties']['Assembly']) if c in feat_by_code else None)
TOWN_AC = {'802896': 'adilabad', '802897': 'sirpur', '802900': 'bellampalle-sc', '802902': 'mancherial',
           '802901': 'chennur-sc', '802898': 'mudhole', '802899': 'nirmal'}
fr.loc[fr.census_2011_code.isin(TOWN_AC), 'tg_ac'] = fr.census_2011_code.map(TOWN_AC)
tahsil_ac = fr.groupby('old_mandal').tg_ac.agg(lambda s: s.value_counts().index[0]).to_dict()
fr['acId'] = fr.old_mandal.map(tahsil_ac)

ACNAME = {i: n for _, i, n, _, _ in AC_LIST}
for _, r in fr[(fr.tg_ac.notna()) & (fr.tg_ac != fr.acId)].iterrows():
    raw = feat_by_code[r.census_2011_code]['properties']['Assembly']
    issue('AC assignment', 'high', f"{r.village_name_2011} ({r.census_2011_code}), {r.old_mandal} tahsil",
          f"Village GIS layer tags it '{raw}'", f"{ACNAME[r.acId]}",
          f"Delimitation Order 2008 assigns the whole {r.old_mandal} tahsil to {ACNAME[r.acId]}; every other village of the tahsil in the same GIS layer is {ACNAME[r.acId]}.")

# current mandal: TGRAC polygon mandal (official GIS), towns by name
TOWN_MANDAL = {'802896': 'Adilabad Urban', '802897': 'Kagaznagar', '802902': 'Mancherial', '802901': 'Mandamarri',
               '802898': 'Bhainsa', '802899': 'Nirmal'}
def cur_mandal(r):
    if r.census_2011_code == '802900':
        return 'Bellampalle' if r.new_mandal == 'Bellampally' else 'Kasipet'
    if r.census_2011_code in TOWN_MANDAL: return TOWN_MANDAL[r.census_2011_code]
    if r.census_2011_code == '569015': return 'Adilabad Rural'  # Census reorg + Analasys agree; GIS polygon disagrees
    return feat_by_code[r.census_2011_code]['properties']['Mandal']
fr['mandal'] = fr.apply(cur_mandal, axis=1)
issue('Mandal assignment', 'low', 'Khanapoor (569015), 1,216 people', 'Village GIS layer draws it inside Adilabad Urban mandal',
      'Adilabad Rural (unchanged)', 'Census reorg workbook (G.O.Ms.No.221) and Analasys both place it in Adilabad Rural; kept there, polygon drawn where the GIS has it.')

def norm_m(s): return re.sub(r'[^a-z]', '', s.lower())
SPELL = {('bellampally', 'bellampalle'), ('bheempur', 'bheempoor'), ('dahegoan', 'dahegaon'), ('dandepally', 'dandepalle'),
         ('dasturabad', 'dastuarabad'), ('gudihatnoor', 'gudihathnur'), ('jainath', 'jainad'), ('kannepally', 'kannepalli'),
         ('kotapally', 'kotapalle'), ('koutala', 'kouthala'), ('lokeswaram', 'lokeshwaram'), ('mamada', 'mamda'),
         ('narsapurg', 'narsapurg'), ('penchicalpet', 'penchikalpet'), ('sirpurt', 'sirpurt'), ('sirpuru', 'sirpuru'),
         ('utnoor', 'utnur'), ('vemanpally', 'vemanpalle'), ('bazarhatnoor', 'bazarhathnoor'), ('nirmalu', 'nirmal'),
         ('kaddampeddur', 'kaddampeddur'), ('nennel', 'nennel')}
for (m_c, m_g), grp in fr.groupby(['new_mandal', 'mandal']):
    a, b = norm_m(m_c), norm_m(m_g)
    if a != b and (a, b) not in SPELL:
        for _, r in grp.iterrows():
            if r.census_2011_code == '802900': continue
            issue('Mandal assignment', 'medium' if r.TOT_P > 0 else 'low', f"{r.village_name_2011} ({r.census_2011_code})",
                  f"Census reorg workbook puts it in {m_c}", f"{MANDAL_DISPLAY.get(m_g, m_g)}",
                  f"Official TGRAC village polygon for code {r.census_2011_code} lies in {m_g} mandal (the map and the totals must agree).")

# ---------------------------------------------------------------- old dashboard (for comparison + caste)
old = json.load(open(OLD))
oldV = old['villages']

# re-key caste profiles: (mandal gis name, village name) -> census code
ckey = {}
for _, r in fr.iterrows():
    ckey.setdefault((norm_m(r.mandal), norm_m(r.village_name_2011)), []).append(r.census_2011_code)
    f = feat_by_code.get(r.census_2011_code)
    if f: ckey.setdefault((norm_m(r.mandal), norm_m(f['properties']['Village'])), []).append(r.census_2011_code)

BC_FIX = {  # sub-caste -> (group, G.O.Ms.No.3 dt 14.08.2014 serial)
    'Tenugu / Mudhiraj': ('D', 'BC-D 79 Mudiraj, Mutrasi, Tenugollu'),
    'Gouds': ('B', 'BC-B 46 Goud (incl. Gamalla, Goundla)'),
    'Kamsali/Vishwabrahmin / Vadrangi / Vadla / Kammari / Ausala': ('B', 'BC-B 61 Viswabrahmin'),
    'Uppari': ('D', 'BC-D 86 Uppara or Sagara'),
    'Aryakshatriya': ('B', 'BC-B 44 Aryakshatriya'),
    'Pusavarla': ('A', 'BC-A 43 Poosala'),
    'Kunapulla': ('A', 'BC-A 34 Kunapuli'),
    'Bukka Ayyawar': ('A', 'BC-A 38 Bukka Ayyavaru'),
    'Arya Marata': ('B', 'BC-B 64 Are Marathi, Maratha (Non-Brahmin)'),
}
caste = {}
moved = collections.Counter()
unk = 0
for v in oldV:
    p = v.get('casteProfile')
    if not p: continue
    codes = list(dict.fromkeys(ckey.get((norm_m(v['mandalName']), norm_m(v['name'])), [])))
    if len(codes) != 1:
        unk += 1
        issue('Caste profile', 'medium', f"{v['name']} ({v['mandalName']})", 'Roll profile could not be tied to one Census village code',
              'Left out of the profile totals', f"{len(codes)} candidate codes")
        continue
    p = json.loads(json.dumps(p))
    groups = collections.Counter()
    for s in p['bcSubcastes']:
        if s['name'] in BC_FIX and s['group'] != BC_FIX[s['name']][0]:
            moved[(s['name'], s['group'], BC_FIX[s['name']][0])] += s['count']
            s['group'] = BC_FIX[s['name']][0]
        groups[s['group']] += s['count']
    p['bcGroups'] = {k: groups.get(k, 0) for k in ['A', 'B', 'C', 'D', 'E', 'unclassified']}
    if codes[0] in caste:
        issue('Caste profile', 'high', v['name'], 'Two roll profiles map to the same village', 'Kept first', codes[0])
        continue
    caste[codes[0]] = p
for (name, a, b), n in moved.items():
    issue('BC classification', 'high', f"Sub-caste '{name}'", f"Grouped as '{a}' ({n:,} roll records)", f"BC-{b}",
          f"Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: {BC_FIX[name][1]}.")

# mandal-level roll summary (Nirmal Caste.xlsx pivot; exact counts, all 8 mandals)
nc = pd.read_excel(B + 'Nirmal Caste.xlsx', sheet_name='Caste', header=None)
roll_mandal = {}
for i in range(1, 9):
    nm = str(nc.iat[i, 0]).replace('_Rural', ' Rural').replace('Narsapur_G', 'Narsapur (G)')
    roll_mandal[nm] = dict(christian=int(nc.iat[i, 1]), hindu=int(nc.iat[i, 2]), muslim=int(nc.iat[i, 3]), records=int(nc.iat[i, 4]),
                           bc=int(nc.iat[i + 14, 1]), oc=int(nc.iat[i + 14, 4]))
village_roll = collections.Counter()
for v in oldV:
    if v.get('casteProfile'): village_roll[v['mandalName'].replace('Narsapur_G', 'Narsapur (G)')] += v['casteProfile']['records']
for nm, r in roll_mandal.items():
    have = village_roll.get(nm, 0)
    if False:
        issue('Caste profile coverage', 'high', f"{nm} mandal", f"Old dashboard carries {have:,} of {r['records']:,} roll records at village level",
              'Mandal-level religion/BC/OC totals now shown from the pivot; village gap listed as unavailable',
              'Nirmal Caste.xlsx (Caste sheet) mandal totals. Fixing village level needs "Master file Final Nirmal.xlsx", which is not in the folder.')

# ---------------------------------------------------------------- villages
PC_OF = {i: pc for _, i, _, _, pc in AC_LIST}
def bbox_of(geom):
    x0, y0, x1, y1 = geom.bounds
    return [round(x0, 5), round(y0, 5), round(x1, 5), round(y1, 5)]
TOWN_POLY = {'802896': 'Adilabad(u)', '802899': 'Nirmal', '802898': 'Bhainsa', '802897': 'Kothapet',
             '802902': 'Mancherial', '802901': 'Mandamarri', '802900': 'Bellampalle'}
town_feat = {}
for f in nocode:
    nm = f['properties']['Village']
    for code, pn in TOWN_POLY.items():
        if nm == pn and f['properties'].get('TOT_P'): town_feat[code] = f

villages, vfeatures = [], []
for _, r in fr.iterrows():
    code = r.census_2011_code
    vid = code
    if code == '802900':
        vid = '802900-A' if r.mandal == 'Bellampalle' else '802900-B'
    f = feat_by_code.get(code) or (town_feat.get(code) if vid != '802900-B' else None)
    geom = shape(f['geometry']) if f else None
    pop = int(r.TOT_P)
    area = 'Urban' if r.tru == 'Urban' else ('Un-inhabited' if pop == 0 else 'Rural')
    status = 'matched' if code in feat_by_code else ('alias' if f else ('urban-no-polygon' if r.tru == 'Urban' else 'no-polygon'))
    district = DISTRICT_NAME.get(r.new_district, r.new_district)
    m = r.mandal
    rec = dict(id=vid, censusCode=code, name=str(r.village_name_2011).strip(), oldMandal=r.old_mandal,
               mandalId=slug(MANDAL_DISPLAY.get(m, m)), mandalName=MANDAL_DISPLAY.get(m, m),
               acId=r.acId, acName=ACNAME[r.acId], pcName=PC_OF[r.acId], district=district,
               areaType=area, unitType=r.census_unit_type, urban=r.tru == 'Urban',
               households=int(r.No_HH), population=pop, male=int(r.TOT_M), female=int(r.TOT_F),
               sc=int(r.P_SC), scMale=int(r.M_SC), scFemale=int(r.F_SC),
               st=int(r.P_ST), stMale=int(r.M_ST), stFemale=int(r.F_ST),
               scSt=int(r.P_SC + r.P_ST), literate=int(r.P_LIT), child06=int(r.P_06),
               casteProfile=caste.get(code) if vid != '802900-B' else None,
               geometryStatus=status, bbox=bbox_of(geom) if geom else None,
               labelPoint=[round(c, 5) for c in geom.representative_point().coords[0]] if geom else None)
    villages.append(rec)
    if geom:
        sg = geom.simplify(0.00025, preserve_topology=True)
        vfeatures.append(dict(type='Feature', properties=dict(id=vid, m=rec['mandalId'], a=rec['acId']), geometry=sg))

# caste / religion profiles from the person-level roll (Master file Final Nirmal.xlsx)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import roll
roll_prof, roll_report, roll_stats, roll_unassigned = roll.build(villages, B + 'Master file Final Nirmal.xlsx')
for v in villages: v['casteProfile'] = roll_prof.get(v['id'])
issue('Caste profile coverage', 'high', 'Nirmal roll (8 mandals)',
      f"Old dashboard used {sum(village_roll.values()):,} roll records at village level (none for Nirmal town)",
      f"{sum(p['records'] for p in roll_prof.values()):,} of {roll_stats['used']:,} records now tied to {len(roll_prof)} Census villages; {sum(c['records'] for c in roll_unassigned.values()):,} records in hamlets with no confirmed parent village shown at mandal level only",
      f"Master file Final Nirmal.xlsx, {roll_stats['rawRows']:,} rows, {roll_stats['duplicateEpic']} duplicate EPIC IDs removed; roll village names matched to Census names (see roll-village-matching.csv)")
if roll_stats['duplicateEpic']:
    issue('Caste roll', 'medium', 'Master file Final Nirmal.xlsx', f"{roll_stats['duplicateEpic']} voters appear twice (same EPIC ID)", 'Counted once', 'EPIC ID is unique per elector')
import csv as _csv
with open(OUT + '/roll-village-matching.csv', 'w', newline='') as fh:
    w = _csv.DictWriter(fh, fieldnames=list(roll_report[0])); w.writeheader(); w.writerows(roll_report)

# integrity
ids = [v['id'] for v in villages]
assert len(ids) == len(set(ids)) == 1749
assert sum(v['population'] for v in villages) == 2741239

# ---------------------------------------------------------------- muslim (district x 2011 tahsil)
mu = pd.read_excel(B + 'muslim population state (1).xlsx')
mu['dn'] = mu['District Name'].str.strip()
MU_D = {'Adilabad': 'Adilabad', 'Komaram Bheem': 'Kumurambheem Asifabad', 'Mancherial': 'Mancherial', 'Nirmal': 'Nirmal'}
mu = mu[mu.dn.isin(MU_D)]
unit_pop = collections.Counter(); unit_villages = collections.defaultdict(list)
for v in villages:
    unit_pop[(v['district'], v['oldMandal'])] += v['population']
    unit_villages[(v['district'], v['oldMandal'])].append(v)
TAHSIL_ALIAS = {'wankidi': 'wankdi', 'gudihatnoor': 'gudihathnoor', 'sirpurt': 'sirpurt', 'bhimini': 'bhimini'}
units = {norm_m(k[0]) + '|' + norm_m(k[1]): k for k in unit_pop}
muslim_unit = {}
tahsil_pop = collections.Counter()
for (d_, t_), n in unit_pop.items(): tahsil_pop[norm_m(t_)] += n
whole_tahsil = {}
for _, r in mu.iterrows():
    t = norm_m(r['Tahsil Name']); t = TAHSIL_ALIAS.get(t, t)
    key = norm_m(MU_D[r.dn]) + '|' + t
    if key in units and int(r['Total Population']) != unit_pop[units[key]] and int(r['Total Population']) == tahsil_pop[t]:
        whole_tahsil[t] = int(r['Muslim Population'])
        issue('Muslim population', 'medium', f"{r['Tahsil Name']} tahsil", f"Workbook lists the whole tahsil ({int(r['Total Population']):,}) under {r.dn} only",
              'Used as one whole-tahsil unit', f"Census 2011 splits it across districts; parts sum to {tahsil_pop[t]:,}. Exact only for areas holding the whole tahsil (e.g. Sirpur AC).")
for _, r in mu.iterrows():
    d = MU_D[r.dn]; t = norm_m(r['Tahsil Name']); t = TAHSIL_ALIAS.get(t, t)
    key = norm_m(d) + '|' + t
    if key not in units:
        issue('Muslim population', 'medium', f"{r['Tahsil Name']} ({r.dn})", 'Tahsil not found in the Census frame', 'Not used', '')
        continue
    u = units[key]
    if t in whole_tahsil: continue
    if int(r['Total Population']) != unit_pop[u]:
        issue('Muslim population', 'high', f"{u[1]} tahsil, {u[0]}", f"Workbook total population {int(r['Total Population']):,}",
              'Not used for this unit', f"Census 2011 PCA total for the same unit is {unit_pop[u]:,}")
        continue
    muslim_unit[u] = int(r['Muslim Population'])
for u in unit_pop:
    if u not in muslim_unit and norm_m(u[1]) not in whole_tahsil:
        issue('Muslim population', 'medium', f"{u[1]} tahsil part in {u[0]} ({unit_pop[u]:,} people)",
              'No row in the Muslim workbook', 'Shown as unavailable (no estimate)', 'muslim population state (1).xlsx has no row for this district/tahsil part')

def muslim_for(vs):
    """Exact Census Muslim count only if vs is a union of whole district x tahsil units, all available."""
    have = collections.Counter((v['district'], v['oldMandal']) for v in vs)
    tot = 0; done = set()
    for u, n in have.items():
        t = norm_m(u[1])
        if t in whole_tahsil:
            if t in done: continue
            parts = [k for k in unit_villages if norm_m(k[1]) == t]
            if any(have.get(k, 0) != len(unit_villages[k]) for k in parts): return None
            tot += whole_tahsil[t]; done.add(t); continue
        if n != len(unit_villages[u]) or u not in muslim_unit: return None
        tot += muslim_unit[u]
    return tot

# ---------------------------------------------------------------- aggregates
SUMF = ['population', 'male', 'female', 'sc', 'scMale', 'scFemale', 'st', 'stMale', 'stFemale', 'households', 'literate', 'child06']
def agg(vs):
    o = {k: sum(v[k] for v in vs) for k in SUMF}
    o['scSt'] = o['sc'] + o['st']
    o['urban'] = sum(v['population'] for v in vs if v['urban']); o['rural'] = o['population'] - o['urban']
    p = o['population'] or 1
    o['scPct'] = round(o['sc'] / p * 100, 4); o['stPct'] = round(o['st'] / p * 100, 4)
    o['scStPct'] = round(o['scSt'] / p * 100, 4); o['urbanPct'] = round(o['urban'] / p * 100, 4)
    m = muslim_for(vs); o['muslim'] = m; o['muslimPct'] = round(m / p * 100, 4) if m is not None else None
    o['villageCount'] = len(vs); o['inhabited'] = sum(1 for v in vs if v['population'] > 0)
    xs = [v['bbox'] for v in vs if v['bbox']]
    o['bbox'] = [min(b[0] for b in xs), min(b[1] for b in xs), max(b[2] for b in xs), max(b[3] for b in xs)] if xs else None
    return o

eci = json.load(open(os.path.join(HERE, 'eci2023.json')))
PM = {'BHRS': 'BRS', 'INC': 'INC', 'BJP': 'BJP'}
WIN = {1: ('Dr. Palvai Harish Babu', 'Koneru Konappa'), 2: ('Vivek Venkat Swamy', 'Balka Suman'), 3: ('Gaddam Vinod', 'Durgam Chinnaiah'),
       4: ('Kokkirala Premsagar Rao', 'Raghunath Verabelli'), 5: ('Kova Laxmi', 'Ajmera Shyam'), 6: ('Vedma Bhojju', 'Johnson Naik Bhukya'),
       7: ('Payal Shanker', 'Jogu Ramanna'), 8: ('Anil Jadhav', 'Soyam Bapu Rao'), 9: ('Alleti Maheshwar Reddy', 'Allola Indrakaran Reddy'),
       10: ('Pawar Ramarao Patel', 'Gaddigari Vittal Reddy')}
constituencies = []
avg = 2741239 / 10
for no, cid, name, res, pc in AC_LIST:
    vs = [v for v in villages if v['acId'] == cid]
    a = agg(vs)
    e = eci[str(no)]
    cands = sorted(e['cands'], key=lambda k: -k['votes'])
    parties = {'BRS': 0, 'INC': 0, 'BJP': 0, 'Others': 0}
    for k in e['cands']: parties[PM.get(k['party'], 'Others')] += k['votes']
    nota = sum(k['votes'] for k in e['cands'] if k['party'] == 'NOTA')
    w, ru = cands[0], cands[1]
    ssr = SSR[no]
    mids = sorted({v['mandalId'] for v in vs})
    a.update(dict(id=cid, no=no, name=name, reservation=res, parliamentConstituency=pc,
                  districts=sorted({v['district'] for v in vs}), mandalIds=mids, mandalCount=len(mids),
                  election2023=dict(electors=e['electors'], votesPolled=e['total'], postal=e['postal'], turnoutPct=e['turnout'], nota=nota,
                                    winner=dict(candidate=WIN[no][0], party=PM.get(w['party'], w['party']), votes=w['votes'], votePct=round(w['votes'] / e['total'] * 100, 2)),
                                    runnerUp=dict(candidate=WIN[no][1], party=PM.get(ru['party'], ru['party']), votes=ru['votes'], votePct=round(ru['votes'] / e['total'] * 100, 2)),
                                    margin=w['votes'] - ru['votes'], parties=parties,
                                    candidates=[dict(party=k['party'], votes=k['votes']) for k in cands]),
                  ssr2025=dict(pollingStations=ssr[0], male=ssr[1], female=ssr[2], thirdGender=ssr[3], ordinary=ssr[4], service=ssr[5], total=ssr[6]),
                  deviationPct=round((a['population'] - avg) / avg * 100, 2),
                  populationSharePct=round(a['population'] / 2741239 * 100, 3)))
    constituencies.append(a)

# winner / runner-up names: confirm party matches ECI, from the old file (names were right there)
oldC = {c['id']: c for c in old['constituencies']}
for c in constituencies:
    o = oldC[c['id']]['election2023']
    assert o['winner']['votes'] == c['election2023']['winner']['votes'], c['id']
    c['election2023']['winner']['candidate'] = o['winner']['candidate']
    c['election2023']['runnerUp']['candidate'] = o['runnerUp']['candidate']
    for p in ['BRS', 'INC', 'BJP', 'Others']:
        if o['parties'][p] != c['election2023']['parties'][p]:
            issue('ECI 2023 results', 'high', f"{c['name']} — {p} votes", f"{o['parties'][p]:,}", f"{c['election2023']['parties'][p]:,}",
                  f"ECI Form-21 detailed results, AC {c['no']} ({p} candidate total; old file kept only winner + runner-up and lumped the third party into Others)")
    op = oldC[c['id']]['population']
    if op != c['population']:
        issue('AC population', 'high', c['name'], f"{op:,}", f"{c['population']:,}",
              f"Sum of Census 2011 villages of tahsils assigned to {c['name']} by the Delimitation Order 2008 ({c['villageCount']} villages)")

mandal_poly = {norm_m(f['properties']['Mandal']): f for f in json.load(open(B + 'adilabad_data/villages_in_depth/raw/tgrac_mandals_4_districts.geojson'))['features']}
mandals = []
mfeatures = []
oldM = {m['gisName']: m for m in old['mandals']}
for m in sorted({v['mandalName'] for v in villages}):
    vs = [v for v in villages if v['mandalName'] == m]
    gis = {v: k for k, v in MANDAL_DISPLAY.items()}.get(m, m)
    a = agg(vs)
    acs = collections.Counter()
    for v in vs: acs[v['acId']] += v['population']
    a.update(dict(id=slug(m), name=m, gisName=gis, district=vs[0]['district'], acIds=[k for k, _ in acs.most_common()],
                  acId=acs.most_common(1)[0][0], acPopulation=dict(acs), oldMandals=sorted({v['oldMandal'] for v in vs})))
    a['acName'] = ACNAME[a['acId']]; a['pcName'] = PC_OF[a['acId']]
    a['split'] = len(acs) > 1
    a['rollSummary'] = roll_mandal.get(m)
    a['rollUnassigned'] = roll_unassigned.get(m)
    f = mandal_poly.get(norm_m(gis)) or mandal_poly.get(norm_m(m))
    if f:
        geo = shape(f['geometry'])
        a['labelPoint'] = [round(c, 5) for c in geo.representative_point().coords[0]]
        mfeatures.append(dict(type='Feature', properties=dict(id=a['id'], name=m, a=a['acId']), geometry=geo.simplify(0.0004, preserve_topology=True)))
        sp = f['properties']
        if sp['Sum_of_TOT_P'] != a['population']:
            issue('Mandal population', 'medium', m, f"Mandal GIS layer attribute TOT_P {sp['Sum_of_TOT_P']:,}", f"{a['population']:,}",
                  'Sum of Census 2011 PCA villages assigned to the mandal (GIS attribute appears to exclude or double-count towns)')
    else:
        issue('Geometry', 'high', m, 'No mandal polygon', '-', '')
    o = oldM.get(gis)
    if o:
        for k in ['population', 'sc', 'st']:
            if o[k] != a[k]:
                issue('Mandal totals', 'high', m, f"old {k} {o[k]:,}", f"{a[k]:,}", 'Sum of Census 2011 PCA village rows (tgrac mandal membership)')
        if sorted(o['acIds']) != sorted(a['acIds']):
            issue('Mandal AC links', 'high', m, f"old ACs {', '.join(ACNAME.get(x, x) for x in o['acIds'])}", ', '.join(ACNAME[x] for x in a['acIds']),
                  'ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule')
    mandals.append(a)
assert len(mandals) == 73, len(mandals)

districts = []
for d in sorted({v['district'] for v in villages}):
    vs = [v for v in villages if v['district'] == d]
    a = agg(vs); a.update(dict(name=d, mandalCount=len({v['mandalId'] for v in vs}), acIds=sorted({v['acId'] for v in vs})))
    districts.append(a)
region = agg(villages)
region.update(dict(name='Adilabad Region — 4 Districts', mandalCount=73, acCount=10,
                   electors2023=sum(c['election2023']['electors'] for c in constituencies),
                   votesPolled2023=sum(c['election2023']['votesPolled'] for c in constituencies),
                   ssr2025=sum(c['ssr2025']['total'] for c in constituencies),
                   pollingStations=sum(c['ssr2025']['pollingStations'] for c in constituencies)))

# old village-level comparison: duplicate ids, missing population
oc = collections.Counter(v['id'] for v in oldV)
dups = [i for i, n in oc.items() if n > 1]
issue('Village identity', 'high', f"{len(dups)} village ids in the old dataset",
      f"{len(dups)} ids are shared by {sum(oc[i] for i in dups)} different village rows (ids were polygon ids, not Census codes)",
      'Every village now keyed by its unique Census 2011 code (Bellampalle (M) split into 802900-A / -B)',
      'Census 2011 PCA location code; workspace de-duplication depends on a unique key')
oldpop = sum(v['population'] for v in oldV)
_idx = collections.defaultdict(list)
for v in villages: _idx[(norm_m(v['mandalName']), norm_m(v['name']), v['population'])].append(v)
for o in oldV:
    c = _idx.get((norm_m(o['mandalName']), norm_m(o['name']), o['population']))
    if c and o['acId'] != c[0]['acId']:
        issue('Village AC', 'high' if o['population'] else 'low', f"{o['name']} ({o['mandalName']}, {o['population']:,} people)",
              f"Old dashboard: {o['acName']}", c[0]['acName'],
              f"{c[0]['oldMandal']} tahsil belongs to {c[0]['acName']} (Delimitation Order 2008); Census code {c[0]['censusCode']}")
if old['district'].get('muslim') != region['muslim']:
    issue('Muslim population', 'high', 'Region total', f"{old['district']['muslim']:,} ({old['district']['muslimPct']:.2f}%) — partial coverage presented as the region total",
          f"{region['muslim']:,} ({region['muslimPct']:.2f}%)", 'Sum of all 52 tahsil rows for the four districts in muslim population state (1).xlsx')

# urban towns (22 towns: Bellampalle parts and Mancherial M + OG merged as in the Census town list)
towns = []
seen = {}
for v in villages:
    if not v['urban']: continue
    key = v['censusCode']
    if key == '570616': key = '802902'   # Seetarampalle OG belongs to Mancherial (M + OG)
    t = seen.get(key)
    if not t:
        t = dict(code=key, name=re.sub(r'\s*\(Part\)', '', v['name']), mandals=[], acId=v['acId'], acName=v['acName'], district=v['district'],
                 population=0, sc=0, st=0, villageIds=[])
        seen[key] = t; towns.append(t)
    t['population'] += v['population']; t['sc'] += v['sc']; t['st'] += v['st']; t['villageIds'].append(v['id'])
    if v['mandalName'] not in t['mandals']: t['mandals'].append(v['mandalName'])
for t in towns:
    if t['code'] == '802902': t['name'] = 'Mancherial (M + OG)'
assert len(towns) == 22 and sum(t['population'] for t in towns) == 760259, (len(towns), sum(t['population'] for t in towns))

# AC polygons: dissolve all village polygons (incl. uncoded forest/reservoir polygons by their AC tag)
acgeo = collections.defaultdict(list)
for f in g['features']:
    c = f['properties'].get('Census_2011_Code'); c = str(c).strip() if c else None
    if c and c in feat_by_code and any(v['censusCode'] == c for v in villages):
        acid = next(v['acId'] for v in villages if v['censusCode'] == c)
    else:
        acid = ac_key(f['properties']['Assembly'])
        if f['properties']['Village'] in TOWN_POLY.values(): acid = TOWN_AC.get(next(k for k, n in TOWN_POLY.items() if n == f['properties']['Village']), acid)
    if acid: acgeo[acid].append(shape(f['geometry']).buffer(0))
afeatures = []
for c in constituencies:
    u = unary_union(acgeo[c['id']]).buffer(0.0002).buffer(-0.0002)
    c['labelPoint'] = [round(x, 5) for x in u.representative_point().coords[0]]
    afeatures.append(dict(type='Feature', properties=dict(id=c['id'], name=c['name']), geometry=u.simplify(0.0005, preserve_topology=True)))
dfe = []
for f in json.load(open(B + 'adilabad_data/villages_in_depth/raw/tgrac_4_districts.geojson'))['features']:
    n = DISTRICT_NAME.get(f['properties']['District'], f['properties']['District'])
    if n.startswith('Kumuram') or n.startswith('Komaram') or n.startswith('Kumurambheem'): n = 'Kumurambheem Asifabad'
    dfe.append(dict(type='Feature', properties=dict(name=n), geometry=shape(f['geometry']).simplify(0.0006, preserve_topology=True)))

def rnd(o):
    if isinstance(o, float): return round(o, 5)
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
    return o
def dump_fc(feats, path):
    fc = dict(type='FeatureCollection', features=[dict(type='Feature', properties=f['properties'], geometry=rnd(mapping(f['geometry']))) for f in feats])
    json.dump(fc, open(path, 'w'), separators=(',', ':'))

dump_fc(vfeatures, f'{OUT}/villages.geojson'); dump_fc(mfeatures, f'{OUT}/mandals.geojson')
dump_fc(afeatures, f'{OUT}/constituencies.geojson'); dump_fc(dfe, f'{OUT}/districts.geojson')

mu_units = {}
for v in villages:
    t = norm_m(v['oldMandal'])
    k = ('*|' + t) if t in whole_tahsil else (norm_m(v['district']) + '|' + t)
    v['muUnit'] = k
    u = mu_units.setdefault(k, dict(villages=0, muslim=None, name=(v['oldMandal'] + ' tahsil' + ('' if t in whole_tahsil else ' (' + v['district'] + ' part)'))))
    u['villages'] += 1
    if t in whole_tahsil: u['muslim'] = whole_tahsil[t]
    elif (v['district'], v['oldMandal']) in muslim_unit: u['muslim'] = muslim_unit[(v['district'], v['oldMandal'])]
caste_vs = [v for v in villages if v['casteProfile']]
meta = dict(title='Adilabad Region — 2026 Delimitation Analysis', censusYear=2011, analysisYear=2026,
            generatedAt=pd.Timestamp.now('UTC').isoformat(),
            lokSabha=old['meta']['lokSabha'],
            casteCoverage=dict(villages=len(caste_vs), mandals=sorted({v['mandalName'] for v in caste_vs}),
                               records=sum(v['casteProfile']['records'] for v in caste_vs)),
            muslimCoverage=dict(mandals=sum(1 for m in mandals if m['muslim'] is not None),
                                acs=sum(1 for c in constituencies if c['muslim'] is not None)),
            sources=[
                dict(name='Census 2011 PCA (village level), Telangana reorganised frame', file='Telangana_2011_Census_Reorg_Complete_v2.xlsx', use='All population, sex, SC/ST, households, literacy'),
                dict(name='TGRAC village / mandal / district polygons', file='tgrac_*_4_districts.geojson', use='Map geometry, current mandal of each village'),
                dict(name='Delimitation Order 2008 (tahsil composition of ACs)', file='derived', use='Village to AC assignment'),
                dict(name='ECI 2023 detailed results (Form 21)', file='eci_2023_telangana_results.pdf', use='Electors, votes, winner, party totals'),
                dict(name='CEO Telangana SSR-2025 electors summary', file='Electors_Summary_SSR-2025_Final_Rolls.pdf', use='2025 electors, polling stations'),
                dict(name='Census 2011 Muslim population by tahsil', file='muslim population state (1).xlsx', use='Muslim population (exact units only)'),
                dict(name='Nirmal electoral-roll caste enumeration', file='Master file Final Nirmal.xlsx', use='Religion, social group, BC sub-caste profile'),
            ])
data = dict(meta=meta, muslimUnits=mu_units, region=region, districts=districts, constituencies=constituencies, mandals=mandals, villages=villages, towns=towns)
json.dump(rnd(data), open(f'{OUT}/data.json', 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(issues, open(f'{OUT}/issues.json', 'w'), indent=1, ensure_ascii=False)
print('villages', len(villages), 'geom', len(vfeatures), 'mandals', len(mandals), 'muslim mandals', meta['muslimCoverage'], 'caste', meta['casteCoverage']['villages'], 'unmatched caste', unk)
print('issues', len(issues), collections.Counter(i['category'] for i in issues))
for c in constituencies: print(c['name'], c['population'], c['muslim'], c['deviationPct'])
