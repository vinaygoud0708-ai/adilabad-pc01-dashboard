"""Aggregate Master file Final Nirmal.xlsx (person-level roll) to Census village codes."""
import pandas as pd, re, json, difflib, collections, sys
MM = {'Nirmal_Rural': 'Nirmal Rural', 'Narsapur_G': 'Narsapur (G)'}
OVR = {  # (roll mandal, roll village) -> census village name, or None = habitation with no confirmed parent village
 ('Nirmal', 'Gajulpet'): 'Nirmal (M)', ('Nirmal', 'Siddapur'): 'Nirmal (M)', ('Nirmal', 'Somwarpet'): 'Nirmal (M)',
 ('Nirmal', 'Vishwanathpet'): 'Nirmal (M)', ('Nirmal', 'Nirmal'): 'Nirmal (M)',
 ('Sarangapur', 'Hanuman Thanda'): 'Jam', ('Sarangapur', 'Mahaveer Thanda'): 'Jam', ('Sarangapur', 'Jam(Peddur)'): 'Jam',
 ('Sarangapur', 'Ippachelima'): 'Kupti', ('Sarangapur', 'Laxminagar'): 'Lakshmipur', ('Sarangapur', 'Ponkooru (Swarna)'): 'Ponkur',
 ('Sarangapur', 'Nagapur (Ravindra Nagar)'): 'Nagapur', ('Sarangapur', 'Borigaon (J)'): 'Boregaon', ('Sarangapur', 'Tandra (Jam)'): 'Tandra',
 ('Sarangapur', 'Chincholi M'): 'Chincholi (Malak)', ('Sarangapur', 'Chincholi(B)'): 'Chincholi (Buzurg)',
 ('Sarangapur', 'Dupya Thanda'): None, ('Sarangapur', 'Ramsingh Thanda'): None, ('Sarangapur', 'Sai Nagar'): None,
 ('Sarangapur', 'Sonapur'): None, ('Sarangapur', 'Lingapur'): None,
 ('Laxmanchanda', 'Tirpelli'): 'Thirpalle', ('Nirmal_Rural', 'Talveda'): 'Talwada', ('Sarangapur', 'Aloor'): 'Alur', ('Sarangapur', 'Kankata'): 'Kamkati',
 ('Laxmanchanda', 'New Kanjar'): 'Kanjar', ('Laxmanchanda', 'Rachapur'): None, ('Laxmanchanda', 'Pottapelly'): None,
 ('Laxmanchanda', 'Wadyal Thanda'): 'Waddyal', ('Laxmanchanda', 'Kanakapur'): 'Kankapur', ('Laxmanchanda', 'Narsapur W'): 'Narsapur',
 ('Dilawarpur', 'Kalwa Thanda'): 'Kalva', ('Dilawarpur', 'Madegaon'): 'Malegaon', ('Dilawarpur', 'New Lolam R.C'): 'New Lolam (R.C.)',
 ('Mamda', 'Jagadamba Thanda'): None, ('Mamda', 'Jairam Thanda'): None, ('Mamda', 'Mondigutta'): None, ('Mamda', 'Thotiguda'): None,
 ('Mamda', 'New Sangvi'): 'Kotha Sangvi (R.C)', ('Mamda', 'Adarshanagar'): 'Adarsanagar (R.C) Kothur @ Edudur',
 ('Mamda', 'Kotha Lingam Palli'): 'Kotha Lingampalle (R.C)',
 ('Narsapur_G', 'Kusli'): None, ('Narsapur_G', 'Narsapur G'): 'Narsapur',
 ('Nirmal_Rural', 'Mujgi (R C)'): 'New Mujgi', ('Nirmal_Rural', 'Manjulapur'): 'Manjlapur (R)', ('Nirmal_Rural', 'Venkatapur'): 'Venkatapur (R)',
 ('Nirmal_Rural', 'Koutla K'): 'Koutla (K)', ('Nirmal_Rural', 'Yellapelli'): 'Yellapalle', ('Nirmal_Rural', 'Yellareddypet'): 'Yellareddipet',
 ('Soan', 'Local velmal R C'): 'Velmel', ('Soan', 'New Velmal'): 'New Velmal', ('Soan', 'Pochampad'): 'Old Pochampad',
 ('Soan', 'Siddalakunta'): 'Siddankunta (New)', ('Soan', 'New Bopparam (R C)'): 'New Bopparam', ('Soan', 'New Bopparam'): 'New Bopparam',
}
BC = {  # sub-caste -> group per G.O.Ms.No.3 (14.08.2014); anything absent stays 'unclassified'
 'A': ['Chakali', 'Vaddera', 'Mangali', 'Medhari', 'Mandula', 'Jangam', 'Budabukkala', 'Pamula', 'Gangireddula', 'Dommari', 'Bahurupula',
       'Pusavarla', 'Poosala', 'Kunapulla', 'Bukka Ayyawar', 'Bestha / Gangaputra'],
 'B': ['Padmashali', 'Kammari', 'Perika', 'Kuruma', 'Kummari', 'Ousali', 'Marati', 'Charys', 'Gandla', 'Kanchari', 'Nakashi', 'Sisa Kammari',
       'Gouds', 'Kamsali/Vishwabrahmin / Vadrangi / Vadla / Kammari / Ausala', 'Aryakshatriya', 'Aryakshetriya', 'Arya Marata'],
 'D': ['Munnurukapu', 'Yadava', 'Tenugu / Mudhiraj', 'Vanjara', 'Mera', 'Bukka', 'Mathura', 'Katika', 'Rangari', 'Arevallu', 'Lingaithala',
       'Thammali', 'Arekapu', 'Batturaju', 'Uppari'],
}
BCG = {s: g for g, xs in BC.items() for s in xs}

def norm(s): return re.sub(r'[^a-z]', '', str(s).lower())

def build(villages, path):
    df = pd.read_excel(path, usecols=['Mandal', 'Villege NaME', 'EPIC ID', 'Sub Caste', 'Cast', 'Religion'])
    raw = len(df)
    dup = df['EPIC ID'].notna() & df.duplicated(subset=['EPIC ID'], keep='first')
    df = df[~dup]
    by_m = collections.defaultdict(dict)
    for v in villages: by_m[v['mandalName']][v['name']] = v
    mapping, report = {}, []
    for (m, vn), n in df.groupby(['Mandal', 'Villege NaME']).size().items():
        mm = MM.get(m, m); names = by_m[mm]
        if (m, vn) in OVR: tgt = OVR[(m, vn)]; how = 'manual' if tgt else 'unassigned'
        else:
            key = lambda s: norm(re.sub(r'\(.*?\)', '', s))
            cand = {key(x): x for x in names}
            best = difflib.get_close_matches(key(vn), list(cand), n=1, cutoff=0.72)
            tgt = cand[best[0]] if best else None; how = 'name match' if tgt else 'unassigned'
        mapping[(m, vn)] = names[tgt]['id'] if tgt else None
        report.append(dict(mandal=mm, rollVillage=vn, records=int(n), censusVillage=tgt, villageId=names[tgt]['id'] if tgt else None, method=how))
    prof = {}; mandal_unassigned = collections.defaultdict(lambda: collections.Counter())
    def blank():
        return dict(records=0, religion=collections.Counter(), social=collections.Counter(), bc=collections.Counter())
    for r in df.itertuples(index=False):
        vid = mapping.get((r.Mandal, r._1))
        rel = norm(r.Religion); cast = norm(r.Cast); sub = str(r._3).strip() if isinstance(r._3, str) else ''
        relk = 'hindu' if rel == 'hindu' else 'muslim' if rel.startswith('muslim') else 'christian' if rel.startswith('christ') or rel.startswith('crist') else ('notStated' if not rel else 'other')
        if cast == 'sc': soc = 'sc'
        elif cast == 'st': soc = 'st'
        elif cast == 'bc': soc = 'bcHindu' if relk == 'hindu' else 'other'
        elif cast == 'oc': soc = 'oc'
        elif cast.startswith('muslim') or relk == 'muslim': soc = 'muslim'
        elif cast.startswith('crist') or relk == 'christian': soc = 'christian'
        else: soc = 'notStated' if not cast else 'other'
        p = prof.setdefault(vid, blank()) if vid else mandal_unassigned[MM.get(r.Mandal, r.Mandal)]
        if vid:
            p['records'] += 1; p['religion'][relk] += 1; p['social'][soc] += 1
            if soc == 'bcHindu': p['bc'][sub or '(not recorded)'] += 1
        else:
            p['records'] += 1; p[relk] += 1; p['soc_' + soc] += 1
    out = {}
    for vid, p in prof.items():
        groups = collections.Counter()
        subs = []
        for s, n in sorted(p['bc'].items(), key=lambda kv: (-kv[1], kv[0])):
            g = BCG.get(s, 'unclassified'); groups[g] += n; subs.append(dict(name=s, count=n, group=g))
        out[vid] = dict(source='Nirmal electoral-roll enumeration (Master file Final Nirmal.xlsx)', records=p['records'],
                        religion={k: p['religion'].get(k, 0) for k in ['hindu', 'muslim', 'christian', 'other', 'notStated']},
                        social={k: p['social'].get(k, 0) for k in ['sc', 'st', 'bcHindu', 'oc', 'muslim', 'christian', 'other', 'notStated']},
                        bcGroups={k: groups.get(k, 0) for k in ['A', 'B', 'C', 'D', 'E', 'unclassified']}, bcSubcastes=subs)
    unassigned = {m: dict(c) for m, c in mandal_unassigned.items()}
    return out, report, dict(rawRows=raw, duplicateEpic=int(dup.sum()), used=len(df)), unassigned

if __name__ == '__main__':
    d = json.load(open(sys.argv[1]))
    out, rep, stats, un = build(d['villages'], sys.argv[2])
    print(stats, 'villages with profile', len(out), 'records assigned', sum(p['records'] for p in out.values()))
    print({m: c['records'] for m, c in un.items()})
    for r in rep: print(f"{r['mandal']:13s}|{r['rollVillage']:24s}|{r['records']:6d}|{r['method']:10s}|{r['censusVillage']}")
