# Adilabad Region — Delimitation & Electoral Baseline Dashboard

A client-ready React + TypeScript dashboard for the **undivided Adilabad region** of Telangana: the four full successor districts of **Adilabad, Nirmal, Kumurambheem Asifabad and Mancherial**, covering all **ten Assembly Constituencies** inside them.

The dashboard anchors **73 current (2025) mandals**, **10 Assembly Constituencies**, **22 Census urban towns** and **1,805 village/town rows**. All demographic figures are the **2011 Census baseline used for 2026 delimitation analysis**, not 2026 population projections. Because every AC lies wholly inside the four-district region, ECI 2023 and SSR-2025 electors and votes are **official whole-AC totals** — nothing is apportioned.

**Live dashboard:** https://vinaygoud0708-ai.github.io/adilabad-pc01-dashboard/

---

## Scope

This is **not** the Adilabad Parliamentary Constituency (which covers seven of the ten ACs) and **not** Adilabad district alone. It is the whole undivided-Adilabad region:

- **Adilabad (ST) PC** — Sirpur, Asifabad (ST), Khanapur (ST), Adilabad, Boath (ST), Nirmal, Mudhole
- **Peddapalle (SC) PC** — Chennur (SC), Bellampalle (SC), Mancherial

The four districts together equal the undivided 2011 Adilabad district exactly.

---

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # production bundle in dist/
pnpm preview      # serve the production build
```

A prebuilt `dist/` is included for direct review. Basemaps use CARTO light tiles and Esri World Imagery — neither requires an API key.

### Environment note

Some Android shared-storage mounts do not allow symlinks, which prevents `node_modules/.bin` creation. If `pnpm install` fails with `EACCES` on a symlink, install and build in an app-private directory and copy `dist/` back to the project. The source tree itself is standard Vite.

---

## What is in the dashboard

- **KPI strip** — total 2011 population, SC, ST, 2023 Assembly electors, votes polled/turnout, and urban share. Values scope dynamically to the region, a district, an AC, a mandal, or a combined mandal + village sandbox.
- **Interactive MapLibre map** — light street basemap plus satellite toggle, no API keys. Mandal fills, thick current mandal borders, ten AC borders, district outer boundaries, AC labels at region zoom, mandal labels on zoom, and gold selection highlight.
- **Full-screen map mode** — enter from the map controls or press `Escape` to exit. Selection, filters, basemap, and layer toggles are preserved. Entering full screen frames the current selection, and **Fit selection** re-frames all selected mandals and villages.
- **Village boundaries and individual village selection** — switch selection granularity to Village, then click a village polygon or pick it from the searchable list. 1,805 Census rows are drawn; 1,613 populated village/town rows are selectable. Blank forest/project rows stay visible as boundaries but are disabled.
- **Mixed mandal + village sandbox** — the new **Both** selection mode lets you pick whole mandals in one list and add individual villages from other mandals in the other list (or on the map). The reallocation sandbox accepts the combined set and moves every selected village together, so villages can be added into a mandal easily.
- **Hover preview** — mandal or village name, parent AC/mandal, district, 2011 population, SC %, ST %, urban share (mandals) or area type (villages).
- **Click-to-inspect** — right-hand inspector with region/4-district profile, AC profile (including parent PC), mandal and village profiles, population, SC/ST and gender splits, urban/rural, delimitation deviation, SSR-2025 roll, official 2023 AC results, both Lok Sabha PCs (2019/2024), and urban towns in scope.
- **Searchable mandal/village checkboxes + map multi-click** — build a combined sandbox and clear it in one action.
- **Cascading geographic filters** — All 4 districts → Assembly segment → Mandal → Village. Each level narrows the next, and the selected scope drives map dimming, the KPI strip, the inspector, and the filtered lists.
- **Interactive boundary layers** — independently toggle Assembly Constituency borders, mandal fills/borders, village boundaries, labels, and the district outline.
- **Reallocation sandbox** — select villages (or whole mandals plus extra villages), choose a target Assembly segment and target mandal, and apply the move. The map keeps the original geometry but marks moved villages with a dashed rose outline; the inspector switches to the receiving AC and recalculates population, SC/ST %, electors, votes polled, turnout, and affected-AC deltas instantly. A scenario export lists each moved village with its source and target assignment. Nothing is written back to the source data.
- **Probable-constituency profile** — a live sandbox card with SC, ST, urban and rural rings, a unit-proportional mosaic, region share, parent-PC label, and an explicit sandbox disclaimer.
- **Three data tabs**
  1. **Constituency × mandal crosswalk** — all 73 current mandals across the 10 ACs, including the five split mandals, with filterable status and CSV export.
  2. **Electoral roll & 2023 results** — AC-level SSR-2025 electors/polling stations and official ECI 2023 electors, votes, turnout and winners, plus a searchable polling-station list (part number, name, location and matched mandal) for seven ACs with CSV export. No booth electors or votes are invented.
  3. **Reconciliation & audit log** — 24 checks (18 pass / 6 warnings / 0 fail), methodology flags, field availability, source inventory, and methodology notes.
- **One-click CSV export** — selected/filtered mandals or villages, a combined sandbox, AC × mandal crosswalk, AC electoral roll, or audit checks. Raw values export without Indian digit grouping.

---

## Verified baseline

| Metric | Value | Source |
|---|---:|---|
| Region population (2011) | **2,741,239** | 1,613 populated Census village/town rows |
| Male / female | **1,369,597 / 1,371,642** | Census 2011 village rows |
| SC population | **488,596** (17.82%) | Census 2011 village rows |
| ST population | **495,794** (18.09%) | Census 2011 village rows |
| Urban population | **760,259** (27.73%) | 22 Census 2011 town rows |
| Rural population | **1,980,980** (72.27%) | Census village rows |
| 2023 Assembly electors | **2,264,477** | Official ECI 2023 detailed results |
| 2023 votes polled | **1,794,191** (79.23%) | Official ECI 2023 detailed results |
| SSR-2025 electors | **2,328,426** | CEO Telangana AC summary |
| Polling stations (SSR-2025) | **2,945** | CEO Telangana AC summary |
| Current mandals | **73** | 2025 TGRAC four-district mandal layer |
| Census village/town rows | **1,805** | 1,613 populated, 192 blank forest/project rows |
| Urban towns | **22** | Census 2011 town rows |

### Districts

| District | Population (2011) | Mandals | Urban |
|---|---:|---:|---:|
| Adilabad | 708,972 | 21 | 167,746 |
| Nirmal | 709,418 | 19 | 151,682 |
| Kumurambheem Asifabad | 515,812 | 15 | 86,984 |
| Mancherial | 807,037 | 18 | 353,847 |
| **Region** | **2,741,239** | **73** | **760,259** |

### Assembly Constituencies

| AC | PC | Mandals (majority) | 2011 population | 2023 electors | Votes polled | Turnout | 2023 winner |
|---|---|---:|---:|---:|---:|---:|---|
| Sirpur | Adilabad (ST) | 9 | 276,142 | 227,164 | 186,880 | 82.27% | Dr. Palvai Harish Babu (BJP) |
| Asifabad (ST) | Adilabad (ST) | 10 | 293,816 | 226,778 | 184,666 | 81.43% | Kova Laxmi (BRS) |
| Khanapur (ST) | Adilabad (ST) | 8 | 278,541 | 220,942 | 174,239 | 78.86% | Vedma Bhojju (INC) |
| Adilabad | Adilabad (ST) | 7 | 283,153 | 240,559 | 188,652 | 78.42% | Payal Shanker (BJP) |
| Boath (ST) | Adilabad (ST) | 11 | 265,609 | 208,599 | 174,018 | 83.42% | Anil Jadhav (BRS) |
| Nirmal | Adilabad (ST) | 8 | 293,212 | 253,551 | 196,931 | 77.67% | Alleti Maheshwar Reddy (BJP) |
| Mudhole | Adilabad (ST) | 8 | 301,519 | 249,826 | 202,202 | 80.94% | Ram Rao Pawar (BJP) |
| Bellampalle (SC) | Peddapalle (SC) | 7 | 215,614 | 173,500 | 141,863 | 81.77% | Gaddam Vinod (INC) |
| Chennur (SC) | Peddapalle (SC) | 5 | 237,990 | 188,417 | 152,230 | 80.79% | Gaddam Vivekanand (INC) |
| Mancherial | Peddapalle (SC) | 5 | 295,643 | 275,141 | 192,510 | 69.97% | Kokkirala Premsagar Rao (INC) |

The ten AC populations sum exactly to 2,741,239, and the 2023 AC electors and votes polled sum exactly to the region totals. `Mandal (majority)` counts assign each split mandal to the AC that holds most of its population; village rows still retain their own AC.

---

## Data pipeline

`scripts/build-region.py` is the reproducible source of every generated JSON and GeoJSON artifact.

```bash
pnpm data          # rebuild src/data/* for the four-district region
python3 scripts/build-booths.py   # then re-apply the polling-station list (add --xlsx <sheet.xlsx> to re-extract it)
```

Requirements:

- Python 3.10+ with `openpyxl`
- `mapshaper` available on `PATH`

The script:

1. Loads the 1,805-row TGRAC village/town layer, 73-mandal layer, four-district layer, the Datameet 10-AC layer, the 2011 Urban Towns workbook, and the official ECI/SSR figures.
2. Aggregates population, male/female, SC/ST totals and SC/ST gender splits from village rows at village → mandal → AC → district → region level.
3. Reconciles split mandals by village population while keeping each village row in its own AC.
4. Simplifies village, mandal, district and AC polygons with mapshaper while preserving every shape.
5. Computes label points and bounding boxes for every mandal, AC and district.
6. Emits `reconciliation-report.json` with totals, checks, flags, field availability, source inventory and methodology.
7. Writes deterministic JSON and RFC 7946 GeoJSON.

### Generated outputs

```
src/data/
  canonical-mapping.json          # region, 10 ACs, 73 mandals, aliases, split-mandal flags
  adilabad-data.json              # region, 10 ACs, 73 mandals, 1,613 villages, 22 towns
  reconciliation-report.json      # machine-readable audit report
  geo/mandals.geojson             # 73 WGS84 current mandal polygons
  geo/constituencies.geojson      # 10 AC polygons clipped to the four-district union
  geo/district.geojson            # 4 district polygons
  geo/villages.geojson            # 1,805 simplified village-area polygons
  geo/forests.geojson             # empty + status "not-supplied"
  geo/rivers.geojson              # empty + status "not-supplied"
```

---

## Data decisions and known gaps

These are deliberately surfaced in the UI and audit log rather than hidden or estimated.

- **2011 is a baseline, not a projection.** No 2026 population figures are inferred.
- **Whole-AC election totals.** All ten ACs lie wholly inside the four districts, so official ECI 2023 and SSR-2025 figures are used without population-share apportionment. Only sub-AC scopes (mandal, village, sandbox) apportion electors and votes in proportion to 2011 population and label them as estimates.
- **Five split mandals.** Mavala (Adilabad / Boath), Sirikonda (Boath / Khanapur), Narsapur_G (Nirmal / Mudhole), Bheemini (Bellampalle / Sirpur) and Kannepalli (Bellampalle / Sirpur) have village rows in two ACs. Village rows keep their own AC; the mandal polygon is coloured by its majority AC and flagged. No synthetic split population is created.
- **TGRAC tag corrections.** One Kerameri village (Gowri) is tagged `ADILABAD (ST)` in the source extract but belongs to Asifabad AC; the blank `Adilabad Assembly` forest row belongs to Adilabad AC. Both are corrected, keeping Adilabad AC at 283,153 and Asifabad at 293,816 while the AC totals still sum to 2,741,239.
- **Urban definition.** Urban population uses the 22 Census 2011 town rows (760,259 people). Bellampalle's two municipal workbook parts are merged and Mancherial includes its Seetaramapalle outgrowth. Town rows are reference records; their population is already inside village and mandal totals and is not added twice.
- **SC/ST gender is available.** The TGRAC village rows publish SC and ST male/female counts, so the dashboard reconciles them instead of warning that they are missing.
- **Reallocation is a what-if, not a redraw.** The sandbox changes the live summary only. Villages keep their original geometry and source rows. Electors and votes are apportioned from the baseline AC in proportion to 2011 population; official polling-station counts and certified 2023 results stay attached to the baseline AC. Reset clears every scenario move.
- **No Form 20 workbook.** Mandal-level vote shares are unavailable and are not estimated. Election data is shown at AC level from official ECI 2023 results.
- **Polling-station list for 7 of 10 ACs.** `scripts/build-booths.py` reads the polling-station mapping sheet and writes `scripts/polling-stations.csv` (2,214 stations: Sirpur, Asifabad, Khanapur, Adilabad, Boath, Nirmal, Mudhole). Only AC, part number, part name and location are kept; the sheet's BLO names and phone numbers are never written out. Each station is matched to a current mandal by the sheet's own mapping (Khanapur, Mudhole), its 2018 station list, Census village names, close spelling, or its neighbouring stations, and the method is shown per row; 67 stations stay unmatched. Bellampalle, Chennur and Mancherial have no rows. The list has no booth electors or votes, so AC totals still use the SSR-2025 summary.
- **Partial 2023 party totals.** ECI detailed results give winner and runner-up vote counts; remaining votes are grouped as `Others`. No full party-wise table is supplied.
- **No Muslim population data.** The field is left empty, never estimated.
- **No forest or river vector data.** Only administrative boundaries were supplied. The forest and river layers ship empty, their switches are disabled, and spatial coverage is marked unavailable.

Full detail is in `src/data/reconciliation-report.json` and the **Reconciliation & audit** tab.

---

## Project structure

```
adilabad-delimitation-dashboard/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.ts
├── tsconfig*.json
├── public/favicon.svg
├── scripts/
│   └── build-region.py
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css
│   ├── types.ts
│   ├── components/
│   │   ├── Header.tsx
│   │   ├── KpiStrip.tsx
│   │   ├── FilterPanel.tsx
│   │   ├── MapView.tsx
│   │   ├── Inspector.tsx
│   │   ├── ReallocationPanel.tsx
│   │   ├── DataTabs.tsx
│   │   ├── ui.tsx
│   │   └── tabs/
│   │       ├── CrosswalkTab.tsx
│   │       ├── BoothTab.tsx
│   │       └── AuditTab.tsx
│   ├── lib/
│   │   ├── aggregate.ts
│   │   ├── csv.ts
│   │   ├── data.ts
│   │   ├── electorate.ts
│   │   ├── format.ts
│   │   └── scenario.ts
│   └── data/
│       ├── canonical-mapping.json
│       ├── adilabad-data.json
│       ├── reconciliation-report.json
│       └── geo/*.geojson
└── dist/                        # production build (generated)
```

---

## Map implementation notes

- Basemaps: CARTO light raster (`basemaps.cartocdn.com/light_all`) and Esri World Imagery (`server.arcgisonline.com/.../World_Imagery`), no key required.
- Layers are added in order: forests → rivers → mandal fills → village fills/outlines → hover/selection → thick mandal borders → AC borders → district boundaries.
- Mandal outlines are deliberately drawn thicker than village boundaries so current mandals stay identifiable at every zoom.
- AC fill colours and border colours are generated from the data, not hardcoded per project.
- Labels are DOM markers rather than symbol-layer glyphs, avoiding external font/glyph dependencies.
- Selection is a multi-select toggle. **Both** mode uses the active list (mandals or villages) to decide what a map click picks, so a whole mandal and individual villages can coexist in one sandbox.
- The inspector shows the region, a district, a single mandal/village, a combined mandal selection, a combined mandal + village sandbox, or an AC.

---

## Deployment

The build uses relative asset paths (`base: './'`), so it works from any static host or subpath:

```bash
pnpm build
# upload dist/
```

**Live:** https://vinaygoud0708-ai.github.io/adilabad-pc01-dashboard/

GitHub Pages serves the prebuilt `dist/` from the `gh-pages` branch. The full source lives on `main` in the same repository:

https://github.com/vinaygoud0708-ai/adilabad-pc01-dashboard

No server-side runtime is required.

---

## Sources

- **Census of India 2011** — TGRAC village/town master and urban-town workbook for the four successor districts.
- **Election Commission of India** — 2023 Telangana Legislative Assembly detailed results; 2019/2024 Lok Sabha winners for Adilabad (ST) and Peddapalle (SC).
- **Chief Electoral Officer, Telangana** — SSR-2025 AC elector summary and polling-station counts.
- **TGRAC 2025 four-district layers** — village, mandal and district polygons (WGS84).
- **Datameet undivided-Adilabad AC layer** — ten Assembly Constituency polygons, clipped to the four-district union.
- **Basemaps** — CARTO and Esri World Imagery.

Source data remains subject to the original government terms. The dashboard is an analytical baseline, not an official delimitation order.
