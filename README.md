# Adilabad PC — Delimitation & Electoral Baseline Dashboard

A client-ready React + TypeScript dashboard for **Adilabad (ST) Parliamentary Constituency**, Telangana, built from the supplied 2011 Census village master, 2023/2024 ECI results, SSR-2025 elector summary, and Telangana current district/mandal shapefiles.

The dashboard anchors **58 current (2025) mandals**, **7 Assembly Constituencies**, and **4 districts** under Adilabad PC. All demographic figures are the **2011 Census baseline used for 2026 delimitation analysis**, not 2026 population projections.

**Live dashboard:** https://vinaygoud0708-ai.github.io/adilabad-pc01-dashboard/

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

- **KPI strip** — total 2011 population, SC population/%, ST population/%, 2023 Assembly electors, votes polled/turnout, and urban share. Values scope dynamically to the PC, selected AC, or multi-mandal/village sandbox.
- **Interactive MapLibre map** — light street basemap plus satellite toggle, no API keys. Mandal fills, current mandal borders, AC borders, PC outer boundary, AC labels at default zoom, mandal labels on zoom, and gold selection highlight.
- **Full-screen map mode** — enter from the map controls or press `Escape` to exit. Selection, filters, basemap, and layer toggles are preserved. Entering full screen frames the current selection, and **Fit selection** re-frames it at any time.
- **Village boundaries and individual village selection** — switch selection granularity to Village, then click a village polygon or pick it from the searchable list. 1,446 Census rows are drawn; 1,300 populated village/town rows are selectable. Blank forest/project rows stay visible as boundaries but are disabled.
- **Hover preview** — mandal or village name, parent AC/mandal, 2011 population, SC %, ST %, urban share (mandals) or area type (villages).
- **Click-to-inspect** — right-hand inspector with population, SC/ST, urban/rural, delimitation deviation and seat equivalent, SSR-2025 roll, official 2023 AC results, Lok Sabha 2019/2024 winners, and urban towns in scope.
- **Searchable mandal/village checkboxes + map multi-click** — build a combined sandbox and clear it in one action.
- **Cascading geographic filters** — District → Assembly segment → Mandal → Village. Each level narrows the next, and the selected scope drives the map dimming, KPI strip, inspector, and filtering lists. Picking a mandal switches the list to its villages automatically.
- **Interactive boundary layers** — independently toggle Assembly Constituency borders, mandal fills/borders, village boundaries, labels, and the PC outline.
- **Reallocation sandbox** — switch to Village mode, select one or more villages, choose a target Assembly segment and target mandal, and apply the move. The map keeps the original geometry but marks moved villages with a dashed rose outline; the inspector switches to the receiving AC and recalculates population, SC/ST %, electors, votes polled, turnout, and affected-AC deltas instantly. A scenario export lists each moved village with its source and target assignment. Nothing is written back to the source data.
- **Probable-constituency profile** — a live sandbox card with SC, ST, urban and rural rings, a unit-proportional mosaic, PC share, and an explicit sandbox disclaimer.
- **Synced filters** — the district/AC/mandal cascade scopes the map, KPIs, inspector, and the crosswalk table; layer switches hide/show admin layers.
- **Three data tabs**
  1. **Constituency × mandal crosswalk** — all 58 current mandals, including the 3 split mandals (Mavala, Sirikonda, Narsapur_G), with filterable status and CSV export.
  2. **Electoral roll & 2023 results** — AC-level SSR-2025 electors/polling stations and official ECI 2023 electors, votes, turnout and winners. No booth rows are invented.
  3. **Reconciliation & audit log** — 26 checks (19 pass / 7 warnings / 0 fail), 10 methodology flags, field availability, source inventory with SHA-256 hashes, and methodology notes.
- **One-click CSV export** — selected/filtered mandals or villages, AC × mandal crosswalk, AC electoral roll, or audit checks. Raw values export without Indian digit grouping.

---

## Verified baseline

| Metric | Value | Source |
|---|---:|---|
| PC population (2011) | **1,991,992** | 1,300 populated Census village/town rows |
| Male / female | **989,999 / 1,001,993** | Census 2011 village rows |
| SC population | **304,147** (15.27%) | Census 2011 village rows |
| ST population | **447,805** (22.48%) | Census 2011 village rows |
| Urban population | **312,947** (15.71%) | 4 Census town rows |
| Rural population | **1,679,045** (84.29%) | Census village rows |
| 2023 Assembly electors | **1,627,419** | Official ECI 2023 detailed results |
| 2023 votes polled | **1,307,588** (80.35%) | Official ECI 2023 detailed results |
| SSR-2025 electors | **1,671,561** | CEO Telangana AC summary |
| Polling stations (SSR-2025) | **2,198** | CEO Telangana AC summary |
| Current mandals | **58** | 21 Adilabad + 19 Nirmal + 15 Kumurambheem Asifabad + 3 Mancherial |
| Census village/town rows | **1,446** | 1,300 populated, 146 blank forest/project rows |
| Urban towns | **4** | Adilabad (u), Nirmal, Bhainsa, Kothapet |

### Assembly Constituencies

| AC | Mandals (majority) | 2011 population | 2023 electors | Votes polled | Turnout | 2023 winner |
|---|---:|---:|---:|---:|---:|---|
| Sirpur | 9 | 276,142 | 227,164 | 186,880 | 82.27% | Dr. Palvai Harish Babu (BJP) |
| Asifabad (ST) | 10 | 293,816 | 226,778 | 184,666 | 81.43% | Kova Laxmi (BRS) |
| Khanapur (ST) | 7 | 278,541 | 220,942 | 174,239 | 78.86% | Vedma Bhojju (INC) |
| Adilabad | 7 | 283,153 | 240,559 | 188,652 | 78.42% | Payal Shanker (BJP) |
| Boath (ST) | 10 | 265,609 | 208,599 | 174,018 | 83.42% | Anil Jadhav (BRS) |
| Nirmal | 8 | 293,212 | 253,551 | 196,931 | 77.67% | Alleti Maheshwar Reddy (BJP) |
| Mudhole | 7 | 301,519 | 249,826 | 202,202 | 80.94% | Ram Rao Pawar (BJP) |

The seven AC populations sum exactly to 1,991,992. The 2023 AC electors and votes polled sum exactly to the PC totals. `Mandal (majority)` counts assign each split mandal to the AC that holds most of its population; village rows still retain their own AC.

---

## Data pipeline

`scripts/build-data.py` is the reproducible source of every generated JSON and GeoJSON artifact.

```bash
pnpm data            # rebuild src/data/*
```

Requirements:

- Python 3.10+
- `mapshaper` available on `PATH`
- Read-only access to the supplied `adilabad_pc01_data/` bundle and `Telanaga Shape Files/`

The script:

1. Loads the 1,446-row village master, 7 AC voter summaries, ECI election history, and municipal reference rows.
2. Aggregates population, male/female and SC/ST from village rows at village → mandal → AC → PC level.
3. Reprojects the 58 current mandals from **UTM 44N** to **EPSG:4326** with mapshaper.
4. Simplifies village polygons to 10% while preserving every shape (1,446 features retained).
5. Computes label points and bounding boxes for every mandal and AC.
6. Emits `reconciliation-report.json` with totals, checks, flags, field availability, source hashes, and methodology.
7. Writes deterministic JSON and RFC 7946 GeoJSON.

### Generated outputs

```
src/data/
  canonical-mapping.json          # ACs, 58 mandals, aliases, split-mandal flags
  adilabad-data.json              # PC, 7 ACs, 58 mandals, 1,300 villages, 4 towns
  reconciliation-report.json      # machine-readable audit report
  geo/mandals.geojson             # 58 WGS84 current mandal polygons
  geo/constituencies.geojson      # 7 AC polygons
  geo/district.geojson            # 1 PC outer boundary
  geo/villages.geojson            # 1,446 simplified village-area polygons
  geo/forests.geojson             # empty + status "not-supplied"
  geo/rivers.geojson              # empty + status "not-supplied"
```

---

## Data decisions and known gaps

These are deliberately surfaced in the UI and audit log rather than hidden or estimated.

- **2011 is a baseline, not a projection.** No 2026 population figures are inferred.
- **Current mandals, not 2008 parents.** The supplied prepared mandal GeoJSON contains only 39 old/2008 parent mandals, so mandal polygons are rebuilt from the 2025 `TS_Mandal_Boundary_621` shapefile. Census rows use their `present_mandal` name.
- **Three split mandals.** Mavala (Adilabad / Boath), Sirikonda (Boath / Khanapur) and Narsapur_G (Nirmal / Mudhole) have village rows in two ACs. Village rows keep their own AC; the mandal polygon is coloured by its majority AC and flagged. No synthetic split population is created.
- **Urban definition.** Only the four Census town rows — Adilabad (u), Nirmal, Bhainsa and Kothapet — are classified urban. Outgrowth areas are not separately published.
- **Reallocation is a what-if, not a redraw.** The sandbox changes the live summary only. Villages keep their original geometry and source rows. Electors and votes are apportioned from the baseline AC in proportion to 2011 population; official polling-station counts and certified 2023 results stay attached to the baseline AC. Reset clears every scenario move.
- **No Form 20 workbook.** Mandal-level vote shares are unavailable and are not estimated. Election data is shown at AC level from official ECI 2023 results.
- **No booth list.** Only AC-level SSR-2025 elector summaries were supplied. The electoral tab does not invent polling-station names, part numbers or booth votes.
- **Partial 2023 party totals.** ECI detailed results give winner and runner-up vote counts; remaining votes are grouped as `Others`. No full party-wise table is supplied.
- **No Muslim population data.** The field is left empty, never estimated.
- **No SC/ST gender split.** Village rows publish SC/ST totals only. Total male/female is available and exact.
- **No forest or river vector data.** Only administrative boundaries were supplied. The forest and river layers ship empty, their switches are disabled, and spatial coverage is marked unavailable.
- **AC districts are mixed.** Sirpur spans Kumurambheem Asifabad + Mancherial; Asifabad (ST) spans Kumurambheem Asifabad + Adilabad; Khanapur (ST) spans Nirmal + Adilabad + Mancherial. The AC header lists all districts and uses the largest-population district as its short label.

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
│   └── build-data.py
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
- Layers are added in order: forests → rivers → mandal fills → village fills/outlines → hover/selection → mandal borders → AC borders → PC boundary.
- AC fill colours and border colours are generated from the data, not hardcoded per project.
- Labels are DOM markers rather than symbol-layer glyphs, avoiding external font/glyph dependencies.
- Selection is a multi-select toggle. The inspector shows a single mandal/village, a combined sandbox, an AC, or the PC.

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

- **Census of India 2011** — merged Adilabad village/town master, mandal and AC assignments.
- **Election Commission of India** — 2023 Telangana Legislative Assembly detailed results; 2019/2024 Lok Sabha winners.
- **Chief Electoral Officer, Telangana** — SSR-2025 AC elector summary and polling-station counts.
- **Telangana current district/mandal shapefiles (2025)** — UTM 44N source geometry, reprojected to WGS84.
- **TGRAC 7-Assembly and Adilabad PC boundary layers** — supplied with the bundle.
- **Basemaps** — CARTO and Esri World Imagery.

Source data remains subject to the original government terms. The dashboard is an analytical baseline, not an official delimitation order.
