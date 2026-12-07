import { useCallback, useMemo, useState } from 'react'
import { Info } from 'lucide-react'
import type { BasemapMode, DataTabKey, LayerKey, LayerVisibility, MixedTab, SelectionMode, Village, Workspace } from './types'
import { acById, data, issues, mandalById, villageById, villagesByMandal } from './lib/data'
import { aggregate, resolveWorkspace } from './lib/aggregate'
import { downloadCsv } from './lib/csv'
import type { CsvColumn } from './lib/csv'
import { todayStamp } from './lib/format'
import { Header } from './components/Header'
import { KpiStrip } from './components/KpiStrip'
import { FilterPanel } from './components/FilterPanel'
import { MapView } from './components/MapView'
import { Inspector } from './components/Inspector'
import type { ScopeKind } from './components/Inspector'
import { DataTabs } from './components/DataTabs'
import { ReallocationPanel } from './components/ReallocationPanel'

const villageColumns: Array<CsvColumn<Village>> = [
  { label: 'Census code (Village_ID)', value: (v) => v.id },
  { label: 'Village / town', value: (v) => v.name },
  { label: 'Current mandal', value: (v) => v.mandalName },
  { label: '2011 tahsil', value: (v) => v.oldMandal },
  { label: 'District', value: (v) => v.district },
  { label: 'Assembly constituency', value: (v) => v.acName },
  { label: 'Parliamentary constituency', value: (v) => v.pcName },
  { label: 'Area type', value: (v) => v.areaType },
  { label: 'Households', value: (v) => v.households },
  { label: 'Population 2011', value: (v) => v.population },
  { label: 'Male', value: (v) => v.male },
  { label: 'Female', value: (v) => v.female },
  { label: 'SC', value: (v) => v.sc },
  { label: 'SC male', value: (v) => v.scMale },
  { label: 'SC female', value: (v) => v.scFemale },
  { label: 'ST', value: (v) => v.st },
  { label: 'ST male', value: (v) => v.stMale },
  { label: 'ST female', value: (v) => v.stFemale },
  { label: 'Literate', value: (v) => v.literate },
  { label: 'Roll electors (Nirmal enumeration)', value: (v) => v.casteProfile?.records ?? '' },
  { label: 'Roll Hindu', value: (v) => v.casteProfile?.religion.hindu ?? '' },
  { label: 'Roll Muslim', value: (v) => v.casteProfile?.religion.muslim ?? '' },
  { label: 'Roll Christian', value: (v) => v.casteProfile?.religion.christian ?? '' },
  { label: 'Roll SC', value: (v) => v.casteProfile?.social.sc ?? '' },
  { label: 'Roll ST', value: (v) => v.casteProfile?.social.st ?? '' },
  { label: 'Roll Hindu BC', value: (v) => v.casteProfile?.social.bcHindu ?? '' },
  { label: 'Roll OC', value: (v) => v.casteProfile?.social.oc ?? '' },
  { label: 'Boundary', value: (v) => v.geometryStatus },
]

const initialLayers: LayerVisibility = { mandals: true, villages: true, acBorders: true, districtBoundary: true, labels: true }

export default function App() {
  const [district, setDistrict] = useState('all')
  const [acId, setAcId] = useState('all')
  const [mandalId, setMandalId] = useState('all')
  const [mode, setMode] = useState<SelectionMode>('mixed')
  const [mixedTab, setMixedTab] = useState<MixedTab>('mandals')
  const [ws, setWs] = useState<Workspace>({ mandals: [], excluded: [], extra: [] })
  const [layers, setLayers] = useState<LayerVisibility>(initialLayers)
  const [basemap, setBasemap] = useState<BasemapMode>('light')
  const [tab, setTab] = useState<DataTabKey>('crosswalk')
  const [realloc, setRealloc] = useState(false)
  const [locateNonce, setLocateNonce] = useState(0)

  const wsList = useMemo(() => resolveWorkspace(ws), [ws])
  const wsIds = useMemo(() => new Set(wsList), [wsList])

  const onDistrict = (d: string) => {
    setDistrict(d)
    if (acId !== 'all' && d !== 'all' && !acById.get(acId)!.districts.includes(d)) setAcId('all')
    if (mandalId !== 'all' && d !== 'all' && mandalById.get(mandalId)!.district !== d) setMandalId('all')
  }
  const onAc = (a: string) => {
    setAcId(a)
    if (mandalId !== 'all' && a !== 'all' && !mandalById.get(mandalId)!.acIds.includes(a)) setMandalId('all')
  }

  const toggleMandal = useCallback((id: string) => {
    setWs((w) => {
      if (w.mandals.includes(id)) {
        const inM = new Set((villagesByMandal.get(id) ?? []).map((v) => v.id))
        return { mandals: w.mandals.filter((m) => m !== id), excluded: w.excluded.filter((x) => !inM.has(x)), extra: w.extra }
      }
      return { mandals: [...w.mandals, id], excluded: w.excluded, extra: w.extra.filter((x) => villageById.get(x)?.mandalId !== id) }
    })
  }, [])
  const toggleVillage = useCallback((id: string) => {
    const v = villageById.get(id)
    if (!v) return
    setWs((w) => {
      if (w.mandals.includes(v.mandalId)) {
        return { ...w, excluded: w.excluded.includes(id) ? w.excluded.filter((x) => x !== id) : [...w.excluded, id] }
      }
      return { ...w, extra: w.extra.includes(id) ? w.extra.filter((x) => x !== id) : [...w.extra, id] }
    })
  }, [])
  const selectMandals = (ids: string[]) => setWs((w) => {
    const set = new Set([...w.mandals, ...ids])
    return { mandals: [...set], excluded: w.excluded, extra: w.extra.filter((x) => !set.has(villageById.get(x)?.mandalId ?? '')) }
  })
  const clearWs = () => setWs({ mandals: [], excluded: [], extra: [] })

  // scope resolution
  const scope = useMemo(() => {
    let kind: ScopeKind
    let villages: Village[]
    let title: string
    let eyebrow: string
    if (wsList.length) {
      kind = 'workspace'
      villages = wsList.map((id) => villageById.get(id)!)
      title = ws.mandals.length && !ws.extra.length && !ws.excluded.length && ws.mandals.length <= 3
        ? ws.mandals.map((m) => mandalById.get(m)!.name).join(' + ')
        : `Custom workspace · ${wsList.length} village${wsList.length === 1 ? "" : "s"}`
      eyebrow = 'Workspace sandbox'
    } else if (mandalId !== 'all') {
      kind = 'mandal'
      const m = mandalById.get(mandalId)!
      villages = villagesByMandal.get(mandalId) ?? []
      title = m.name
      eyebrow = `Mandal · ${m.district} district`
    } else if (acId !== 'all') {
      kind = 'ac'
      const c = acById.get(acId)!
      villages = data.villages.filter((v) => v.acId === acId)
      title = c.name
      eyebrow = `Assembly constituency ${c.no} · ${c.parliamentConstituency}`
    } else if (district !== 'all') {
      kind = 'district'
      villages = data.villages.filter((v) => v.district === district)
      title = `${district} district`
      eyebrow = 'District · 2016 successor of undivided Adilabad'
    } else {
      kind = 'region'
      villages = data.villages
      title = 'Undivided Adilabad region'
      eyebrow = 'Region · 4 districts · 10 ACs · 2 PCs'
    }
    return { kind, villages, title, eyebrow }
  }, [wsList, ws, mandalId, acId, district])

  const agg = useMemo(() => aggregate(scope.villages), [scope.villages])
  const ac = scope.kind === 'ac' ? acById.get(acId)! : null
  const mandal = scope.kind === 'mandal' ? mandalById.get(mandalId)! : scope.kind === 'workspace' && agg.mandalIds.length === 1 ? mandalById.get(agg.mandalIds[0]) ?? null : null
  const official = scope.kind === 'ac' || scope.kind === 'region'

  const filterBounds = useMemo(() => {
    if (mandalId !== 'all') return mandalById.get(mandalId)!.bbox
    if (acId !== 'all') return acById.get(acId)!.bbox
    if (district !== 'all') return data.districts.find((d) => d.name === district)!.bbox
    return null
  }, [district, acId, mandalId])

  const exportScope = () => downloadCsv(`adilabad-${scope.kind}-${todayStamp()}.csv`, scope.villages, villageColumns)
  const exportAll = () =>
    downloadCsv(`adilabad-mandals-${todayStamp()}.csv`, data.mandals, [
      { label: 'Mandal', value: (m) => m.name },
      { label: 'District', value: (m) => m.district },
      { label: '2011 tahsil(s)', value: (m) => m.oldMandals.join('; ') },
      { label: 'AC(s)', value: (m) => m.acIds.map((a) => acById.get(a)!.name).join('; ') },
      { label: 'Villages', value: (m) => m.villageCount },
      { label: 'Population 2011', value: (m) => m.population },
      { label: 'Male', value: (m) => m.male },
      { label: 'Female', value: (m) => m.female },
      { label: 'SC', value: (m) => m.sc },
      { label: 'ST', value: (m) => m.st },
      { label: 'Urban', value: (m) => m.urban },
      { label: 'Muslim (Census 2011, exact units only)', value: (m) => m.muslim ?? 'unavailable' },
    ])

  const clickTarget = mode === 'mandal' ? 'mandal' : mode === 'village' ? 'village' : mixedTab === 'mandals' ? 'mandal' : 'village'

  return (
    <div className="min-h-screen">
      <Header onExport={exportAll} issueCount={issues.length} onAudit={() => { setTab('audit'); document.getElementById('data-tabs')?.scrollIntoView({ behavior: 'smooth' }) }} />
      <main className="mx-auto max-w-[1760px] space-y-4 px-4 py-4 sm:px-6">
        <KpiStrip
          k={{
            scopeLabel: scope.title,
            population: agg.population,
            sc: agg.sc,
            scPct: agg.scPct,
            st: agg.st,
            stPct: agg.stPct,
            electors: ac ? ac.election2023.electors : scope.kind === 'region' ? data.region.electors2023 : agg.estElectors2023,
            electorsEstimated: !official,
            votes: ac ? ac.election2023.votesPolled : scope.kind === 'region' ? data.region.votesPolled2023 : agg.estVotes2023,
            turnout: ac ? ac.election2023.turnoutPct : scope.kind === 'region' ? (data.region.votesPolled2023 / data.region.electors2023) * 100 : null,
            urbanPct: agg.urbanPct,
            urban: agg.urban,
          }}
        />
        <div className="grid gap-4 xl:grid-cols-[330px_minmax(0,1fr)_400px]">
          <FilterPanel
            district={district} acId={acId} mandalId={mandalId}
            onDistrict={onDistrict} onAc={onAc} onMandal={setMandalId}
            mode={mode} onMode={setMode} mixedTab={mixedTab} onMixedTab={setMixedTab}
            ws={ws} wsIds={wsIds}
            onToggleMandal={toggleMandal} onToggleVillage={toggleVillage} onSelectMandals={selectMandals} onClear={clearWs}
            layers={layers} onLayer={(k: LayerKey, v: boolean) => setLayers((l) => ({ ...l, [k]: v }))}
            exportLabel={`Export ${scope.villages.length.toLocaleString('en-IN')} ${scope.kind === 'workspace' ? 'workspace' : scope.kind} villages`}
            onExport={exportScope}
          />
          <div className="min-w-0">
            <MapView
              ws={ws} wsIds={wsIds} clickTarget={clickTarget}
              focusBounds={scope.kind === 'workspace' && locateNonce ? agg.bbox : filterBounds}
              focusKey={`${district}|${acId}|${mandalId}|${locateNonce}`}
              highlightMandal={mandalId} highlightAc={acId}
              layers={layers} basemap={basemap} onBasemap={setBasemap}
              onMandalClick={toggleMandal} onVillageClick={toggleVillage}
              scopeKicker={scope.eyebrow} scopeName={scope.title}
            />
          </div>
          <Inspector
            kind={scope.kind} eyebrow={scope.eyebrow} title={scope.title} agg={agg} ac={ac} mandal={mandal}
            onLocate={() => setLocateNonce((n) => n + 1)}
            onClear={wsList.length ? clearWs : mandalId !== 'all' || acId !== 'all' || district !== 'all' ? () => { setDistrict('all'); setAcId('all'); setMandalId('all') } : null}
            onReallocate={scope.kind === 'workspace' ? () => setRealloc(true) : null}
          />
        </div>
        <DataTabs tab={tab} onTab={setTab} scopeVillages={scope.villages} scopeLabel={scope.title} wsIds={wsIds} />
        <footer className="flex items-start gap-2 pb-6 text-[11px] leading-4 text-ink-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Demographics: Census 2011 PCA at Census village code level. AC membership: Delimitation Order 2008 (whole 2011 tahsils). Elections: ECI 2023 Form-21 and CEO Telangana SSR-2025, official only at whole-AC level; any figure for a part of an AC is an estimate and labelled so.
            Religion and caste: Nirmal electoral-roll enumeration, 8 mandals only. Missing values are shown as unavailable, never estimated. Built {data.meta.generatedAt.slice(0, 10)}.
          </p>
        </footer>
      </main>
      {realloc && wsList.length ? <ReallocationPanel ids={wsList} onClose={() => setRealloc(false)} /> : null}
    </div>
  )
}
