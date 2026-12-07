import json, collections, csv
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
iss = json.load(open(os.path.join(HERE, '../src/data/issues.json'))); d = json.load(open(os.path.join(HERE, '../src/data/data.json')))
out = (sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..')).rstrip('/') + '/'
with open(out + 'data-errors.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['category', 'severity', 'where', 'found', 'fixed', 'evidence']); w.writeheader(); w.writerows(iss)
by = collections.defaultdict(list)
for i in iss: by[i['category']].append(i)
L = ['# Adilabad dashboard data audit', '',
     f"{len(iss)} errors found in the current dashboard data, checked against your raw files. Every one is fixed in the new build. Full list with evidence: data-errors.csv.", '',
     '## The big ones', '',
     '- **ECI 2023 party votes are wrong in all 10 ACs.** The old data kept only the winner and runner-up and put the third main party into "Others" (e.g. Khanapur shows BJP 0; ECI says 52,398). Fixed from the ECI Form-21 PDF, every candidate summed; totals tie to votes polled exactly.',
     '- **AC populations are wrong in all 10 ACs** (e.g. Khanapur 257,386 → 278,541; Mudhole 314,414 → 301,519). Rebuilt village by village using the Delimitation Order 2008 rule that each AC is a set of whole 2011 tahsils.',
     '- **47 villages sat in the wrong AC** (e.g. Thimmapur CT 13,485 people in Mudhole instead of Khanapur; Rebbana in Sirpur instead of Asifabad), from name-matching mistakes.',
     '- **65 village IDs were shared by 136 different villages**, so the workspace could double count. Every village is now keyed by its unique Census 2011 code.',
     '- **Naspur / Mancherial mandals swapped ~73,600 people** (Naspur, Singapur, Teegalpahad, Thallapalle CTs were counted in Mancherial). Mandal totals now follow the official TGRAC polygons.',
     '- **20 mandals listed ACs they are not in** (e.g. Dandepalle linked to 4 ACs; it is wholly Mancherial). Only 4 mandals truly span two ACs: Bheemini, Kannepalli, Narsapur (G), Sirikonda.',
     f"- **Region Muslim population understated**: 181,309 (6.6%) shown; the Census 2011 tahsil file gives {d['region']['muslim']:,} ({d['region']['muslimPct']:.2f}%). Exact Muslim counts now for all 10 ACs, 2 districts and {d['meta']['muslimCoverage']['mandals']} mandals; elsewhere it is marked unavailable, not estimated.",
     '- **8 BC sub-castes in the wrong or no group** (Tenugu/Mudhiraj 6,938 records → BC-D; Gouds 1,350 → BC-B; etc., per G.O.Ms.No.3 of 2014).',
     f"- **Caste data covered only part of the roll**: the old build used about 115,000 Nirmal roll records and none from Nirmal town. Now {d['meta']['casteCoverage']['records']:,} of 219,752 records are tied to {d['meta']['casteCoverage']['villages']} Census villages (all 8 mandals incl. Nirmal town); the rest are hamlets with no confirmed parent village, shown per mandal (see roll-village-matching.csv).",
     '- **"Gundla"** is left as its own sub-caste with no BC group, as you asked.', '',
     '## By category', '']
for cat, xs in sorted(by.items(), key=lambda kv: -len(kv[1])):
    L.append(f"### {cat} ({len(xs)})"); L.append('')
    L.append('| Where | Old / found | Corrected | Evidence |'); L.append('|---|---|---|---|')
    for i in xs[:60]:
        L.append(f"| {i['where']} | {i['found']} | {i['fixed']} | {i['evidence']} |".replace('\n', ' '))
    L.append('')
open(out + 'data-audit.md', 'w').write('\n'.join(L))
print(len(L))
