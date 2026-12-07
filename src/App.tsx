import { useMemo, useState } from 'react'
import { Database, Info, Sparkles, X } from 'lucide-react'
import type { BasemapMode, DataTabKey, FocusTarget, LayerKey, LayerVisibility, Mandal, Village } from './types'
import { data } from './lib/data'
import { acById, mandalById, villageById } from './lib/data'
import { aggregateConstituency, aggregateDistrict, aggregateMandals, aggregateVillages } from './lib/aggregate'
import type { InspectorScope } from './components/Inspector'
import type { SelectionMode } from './components/FilterPanel'
import { buildScenario, scenarioAggregate } from './lib/scenario'
import type { AllocationMap } from './lib/electorate'
import { downloadCsv } from './lib/csv'
import type { CsvColumn } from './lib/csv'
import { todayStamp, pctOf } from './lib/format'
import { Header } from './components/Header'
import { KpiStrip } from './components/KpiStrip'
import { FilterPanel } from './components/FilterPanel'
import { MapView } from './components/MapView'
import { Inspector } from './components/Inspector'
import { DataTabs } from './components/DataTabs'
import { Badge } from './components/ui'

const initialLayers: LayerVisibility = {
  mandals: true,
  villages: true,
  acBorders: true,
  districtBoundary: true,
  labels: true,
  forests: false,
  rivers: false,
}

const mandalExportColumns: Array<CsvColumn<Mandal>> = [
  { key: 'mandal', label: 'Mandal', value: (mandal) => mandal.name },
  { key: 'census_name', label: 'Census name', value: (mandal) => mandal.censusName },
  { key: 'assembly_constituency', label: 'Assembly Constituency', value: (mandal) => mandal.acName },
  { key: 'parliamentary_constituency', label: 'Parliamentary Constituency', value: (mandal) => mandal.pcName },
  { key: 'population_2011', label: 'Population 2011', value: (mandal) => mandal.population },
  { key: 'sc', label: 'SC population', value: (mandal) => mandal.sc },
  { key: 'sc_pct', label: 'SC %', value: (mandal) => mandal.scPct ?? '' },
  { key: 'st', label: 'ST population', value: (mandal) => mandal.st },
  { key: 'st_pct', label: 'ST %', value: (mandal) => mandal.stPct ?? '' },
  { key: 'sc_st', label: 'SC + ST population', value: (mandal) => mandal.scSt },
  { key: 'sc_male', label: 'SC male', value: (mandal) => mandal.scMale },
  { key: 'sc_female', label: 'SC female', value: (mandal) => mandal.scFemale },
  { key: 'st_male', label: 'ST male', value: (mandal) => mandal.stMale },
  { key: 'st_female', label: 'ST female', value: (mandal) => mandal.stFemale },
  { key: 'urban', label: 'Urban population', value: (mandal) => mandal.urban },
  { key: 'rural', label: 'Rural population', value: (mandal) => mandal.rural },
  { key: 'urban_pct', label: 'Urban %', value: (mandal) => mandal.urbanPct ?? '' },
  { key: 'booth_electors', label: 'Polling-station electors', value: (mandal) => mandal.boothElectors ?? '' },
  { key: 'booth_count', label: 'Polling stations', value: (mandal) => mandal.boothCount },
  { key: 'booth_coverage', label: 'Booth coverage', value: (mandal) => mandal.boothCoverage },
  { key: 'population_share_pct', label: 'District population share %', value: (mandal) => mandal.populationSharePct ?? '' },
]

const villageExportColumns: Array<CsvColumn<Village>> = [
  { key: 'village', label: 'Village', value: (village) => village.name },
  { key: 'mandal', label: 'Mandal', value: (village) => village.mandalName },
  { key: 'assembly_constituency', label: 'Assembly Constituency', value: (village) => village.acName },
  { key: 'district', label: 'District', value: (village) => village.district },
  { key: 'old_census_mandal', label: 'Old Census mandal', value: (village) => village.oldMandal },
  { key: 'area_type', label: 'Area type', value: (village) => village.areaType },
  { key: 'population_2011', label: 'Population 2011', value: (village) => village.population },
  { key: 'sc', label: 'SC population', value: (village) => village.sc },
  { key: 'sc_male', label: 'SC male', value: (village) => village.scMale },
  { key: 'sc_female', label: 'SC female', value: (village) => village.scFemale },
  { key: 'st', label: 'ST population', value: (village) => village.st },
  { key: 'st_male', label: 'ST male', value: (village) => village.stMale },
  { key: 'st_female', label: 'ST female', value: (village) => village.stFemale },
  { key: 'sc_st', label: 'SC + ST population', value: (village) => village.scSt },
  { key: 'boundary_status', label: 'Boundary match', value: (village) => village.geometryStatus },
  { key: 'polygon_count', label: 'Boundary polygons', value: (village) => village.polygonIds.length },
]

export default function App() {
  // A workspace is built from whole mandals, minus any villages the user
  // unchecks inside those mandals, plus extra villages picked from elsewhere.
  // All three sets are resolved to unique Village_IDs before any total is
  // computed, so a village can never be counted twice.
  const [selectedMandalIds, setSelectedMandalIds] = useState<string[]>([])
  const [excludedVillageIds, setExcludedVillageIds] = useState<string[]>([])
  const [extraVillageIds, setExtraVillageIds] = useState<string[]>([])
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('mandal')
  const [mixedList, setMixedList] = useState<'mandal' | 'village'>('mandal')
  const [districtFilter, setDistrictFilter] = useState('all')
  const [acFilter, setAcFilter] = useState('all')
  const [mandalFilter, setMandalFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [layers, setLayers] = useState<LayerVisibility>(initialLayers)
  const [basemap, setBasemap] = useState<BasemapMode>('light')
  const [focus, setFocus] = useState<FocusTarget | null>(null)
  const [activeTab, setActiveTab] = useState<DataTabKey>('crosswalk')
  const [mapFullscreen, setMapFullscreen] = useState(false)
  const [allocations, setAllocations] = useState<AllocationMap>({})

  const scenario = useMemo(() => buildScenario(allocations), [allocations])
  const scenarioActive = scenario.movedVillageCount > 0

  const selectedMandals = useMemo(
    () => data.mandals.filter((mandal) => selectedMandalIds.includes(mandal.id)),
    [selectedMandalIds],
  )
  const selectedMandalIdSet = useMemo(() => new Set(selectedMandalIds), [selectedMandalIds])
  const excludedVillageIdSet = useMemo(() => new Set(excludedVillageIds), [excludedVillageIds])
  const extraVillageIdSet = useMemo(() => new Set(extraVillageIds), [extraVillageIds])

  // The single source of truth for every total: (whole mandals − unchecked
  // villages) ∪ extra villages, de-duplicated by Village_ID.
  const sandboxVillages = useMemo(() => {
    const byId = new Map<string, Village>()
    for (const village of data.villages) {
      const inSelectedMandal = selectedMandalIdSet.has(village.mandalId)
      const included =
        (inSelectedMandal && !excludedVillageIdSet.has(village.id)) || extraVillageIdSet.has(village.id)
      if (included) byId.set(village.id, village)
    }
    return Array.from(byId.values())
  }, [selectedMandalIdSet, excludedVillageIdSet, extraVillageIdSet])

  const workspaceActive = selectedMandalIds.length > 0 || extraVillageIds.length > 0

  const acFilterObject = acFilter === 'all' ? null : (acById.get(acFilter) ?? null)
  const mandalFilterObject = mandalFilter === 'all' ? null : (mandalById.get(mandalFilter) ?? null)

  const acOptions = useMemo(
    () =>
      data.constituencies.filter(
        (ac) => districtFilter === 'all' || ac.districts.includes(districtFilter),
      ),
    [districtFilter],
  )

  const mandalOptions = useMemo(
    () =>
      data.mandals.filter((mandal) => {
        if (districtFilter !== 'all' && mandal.district !== districtFilter) return false
        if (acFilter !== 'all' && mandal.acId !== acFilter && !mandal.acIds.includes(acFilter)) return false
        return true
      }),
    [districtFilter, acFilter],
  )

  const scopeMandals = useMemo(
    () =>
      data.mandals.filter((mandal) => {
        if (districtFilter !== 'all' && mandal.district !== districtFilter) return false
        if (acFilter !== 'all' && mandal.acId !== acFilter && !mandal.acIds.includes(acFilter)) return false
        if (mandalFilter !== 'all' && mandal.id !== mandalFilter) return false
        return true
      }),
    [districtFilter, acFilter, mandalFilter],
  )

  const scope: InspectorScope = workspaceActive
    ? { kind: 'combined', mandals: selectedMandals, villages: sandboxVillages }
    : mandalFilterObject
      ? { kind: 'mandal', mandal: mandalFilterObject }
      : acFilterObject
        ? { kind: 'ac', ac: acFilterObject }
        : districtFilter !== 'all'
          ? { kind: 'area', district: districtFilter, mandals: scopeMandals }
          : { kind: 'district' }

  const aggregate = useMemo(() => {
    if (scope.kind === 'combined') {
      const base = aggregateVillages(sandboxVillages, allocations)
      // Census Muslim is mandal-level; sum it only when every selected mandal
      // carries data, so we never undercount by silently dropping mandals.
      const muslimValues = scope.mandals.map((m) => m.muslim)
      if (muslimValues.every((v) => v !== null)) {
        const muslim = muslimValues.reduce((a, b) => a + (b ?? 0), 0)
        return { ...base, muslim, muslimPct: pctOf(muslim, base.population) }
      }
      return base
    }
    if (scenarioActive) {
      if (scope.kind === 'mandal') {
        const total = scenario.mandalTotals.get(scope.mandal.id)
        if (total) return scenarioAggregate(total, { estimated: true })
      }
      if (scope.kind === 'ac') {
        const total = scenario.acTotals.get(scope.ac.id)
        if (total) {
          return scenarioAggregate(total, { estimated: true, mandalCount: scope.ac.mandalCount })
        }
      }
      if (scope.kind === 'area') {
        const total = scenario.districtTotals.get(scope.district)
        if (total) return scenarioAggregate(total, { estimated: true })
      }
      if (scope.kind === 'district') {
        return scenarioAggregate(scenario.pcTotals, { estimated: true })
      }
    }
    if (scope.kind === 'mandal') return aggregateMandals([scope.mandal])
    if (scope.kind === 'ac') return aggregateConstituency(scope.ac)
    if (scope.kind === 'area') return aggregateMandals(scope.mandals)
    return aggregateDistrict(data.district)
  }, [selectedMandals, sandboxVillages, scope, scenario, scenarioActive, allocations])

  const kpiScope = useMemo(() => {
    const scenarioTag = scenarioActive
      ? ` · reallocation: ${scenario.movedVillageCount} village${scenario.movedVillageCount === 1 ? '' : 's'} moved`
      : ''
    if (workspaceActive) {
      return {
        label: `${selectedMandals.length} mandal${selectedMandals.length === 1 ? '' : 's'} + ${sandboxVillages.length} village${sandboxVillages.length === 1 ? '' : 's'}`,
        kind: 'selection' as const,
        detail: `Combined sandbox · whole mandals minus excluded villages plus extra villages · 2011 Census${scenarioTag}`,
      }
    }
    if (scope.kind === 'mandal') {
      return {
        label: scope.mandal.name,
        kind: 'mandal' as const,
        detail: `${scope.mandal.acName} AC · ${scope.mandal.district} district${scenarioTag}`,
      }
    }
    if (scope.kind === 'ac') {
      return {
        label: `${scope.ac.name} AC`,
        kind: 'ac' as const,
        detail: `${scope.ac.mandalCount} mandals · 2011 Census · official ECI 2023 result${scenarioTag}`,
      }
    }
    if (scope.kind === 'area') {
      return {
        label: scope.district,
        kind: 'area' as const,
        detail: `District scope · ${scope.mandals.length} mandals · 2011 Census${scenarioTag}`,
      }
    }
    return {
      label: 'Adilabad Region · 4 districts',
      kind: 'district' as const,
      detail: `73 mandals · 10 ACs · 4 districts · 2011 Census baseline${scenarioTag}`,
    }
  }, [
    selectedMandals,
    sandboxVillages,
    scope,
    scenarioActive,
    scenario.movedVillageCount,
  ])

  const filteredMandals = useMemo(() => {
    const query = search.trim().toLowerCase()
    return data.mandals.filter((mandal) => {
      if (districtFilter !== 'all' && mandal.district !== districtFilter) return false
      if (acFilter !== 'all' && mandal.acId !== acFilter && !mandal.acIds.includes(acFilter)) return false
      if (mandalFilter !== 'all' && mandal.id !== mandalFilter) return false
      if (!query) return true
      return `${mandal.name} ${mandal.censusName} ${mandal.acName} ${mandal.gisName} ${mandal.district}`
        .toLowerCase()
        .includes(query)
    })
  }, [districtFilter, acFilter, mandalFilter, search])

  const filteredVillages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return data.villages.filter((village) => {
      if (districtFilter !== 'all' && village.district !== districtFilter) return false
      if (acFilter !== 'all' && village.acId !== acFilter) return false
      if (mandalFilter !== 'all' && village.mandalId !== mandalFilter) return false
      if (!query) return true
      return `${village.name} ${village.mandalName} ${village.acName} ${village.oldMandal} ${village.areaType} ${village.district}`
        .toLowerCase()
        .includes(query)
    })
  }, [districtFilter, acFilter, mandalFilter, search])

  function resetFilters() {
    setDistrictFilter('all')
    setAcFilter('all')
    setMandalFilter('all')
    setSearch('')
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
    setFocus({ kind: 'district', nonce: Date.now() })
  }

  function applyDistrictFilter(id: string) {
    setDistrictFilter(id)
    setAcFilter('all')
    setMandalFilter('all')
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
    setFocus({
      kind: id === 'all' ? 'district' : 'districtArea',
      id: id === 'all' ? undefined : id,
      nonce: Date.now(),
    })
  }

  function applyAcFilter(id: string) {
    setAcFilter(id)
    setMandalFilter('all')
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
    if (id !== 'all' && districtFilter !== 'all') {
      const ac = acById.get(id)
      if (!ac?.districts.includes(districtFilter)) setDistrictFilter('all')
    }
    setFocus({
      kind: id === 'all' ? 'district' : 'ac',
      id: id === 'all' ? undefined : id,
      nonce: Date.now(),
    })
  }

  function applyMandalFilter(id: string) {
    setMandalFilter(id)
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
    if (id !== 'all') setSelectionMode('village')
    if (id === 'all') return
    const mandal = mandalById.get(id)
    if (!mandal) return
    if (districtFilter !== 'all' && mandal.district !== districtFilter) setDistrictFilter('all')
    setAcFilter(mandal.acId)
    setFocus({ kind: 'mandal', id, nonce: Date.now() })
  }

  function changeSelectionMode(mode: SelectionMode) {
    setSelectionMode(mode)
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
  }

  function toggleMandal(id: string) {
    const mandal = mandalById.get(id)
    if (!mandal) return
    if (selectedMandalIds.includes(id)) {
      setSelectedMandalIds((current) => current.filter((value) => value !== id))
      setExcludedVillageIds((current) =>
        current.filter((vid) => !data.villages.some((v) => v.id === vid && v.mandalId === id)),
      )
      return
    }
    if (acFilter !== 'all' && mandal.acId !== acFilter) {
      if (selectionMode === 'mixed') {
        setAcFilter('all')
        setMandalFilter('all')
        if (districtFilter !== 'all' && mandal.district !== districtFilter) setDistrictFilter('all')
        setSelectedMandalIds((current) => [...current, id])
        return
      }
      setAcFilter(mandal.acId)
      setMandalFilter('all')
      if (districtFilter !== 'all' && mandal.district !== districtFilter) setDistrictFilter('all')
      setSelectedMandalIds([id])
      return
    }
    if (mandalFilter !== 'all' && mandal.id !== mandalFilter) setMandalFilter('all')
    if (districtFilter !== 'all' && mandal.district !== districtFilter) setDistrictFilter('all')
    setSelectedMandalIds((current) => [...current, id])
  }

  function removeMandal(id: string) {
    setSelectedMandalIds((current) => current.filter((value) => value !== id))
    setExcludedVillageIds((current) =>
      current.filter((vid) => !data.villages.some((v) => v.id === vid && v.mandalId === id)),
    )
  }

  function selectManyMandals(ids: string[]) {
    setSelectedMandalIds((current) => Array.from(new Set([...current, ...ids])))
  }

  function toggleExtraVillage(id: string) {
    const village = villageById.get(id)
    if (!village || (village.geometryStatus !== 'matched' && village.geometryStatus !== 'alias')) return
    setExtraVillageIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    )
  }

  function toggleExcludedVillage(id: string) {
    const village = villageById.get(id)
    if (!village || !selectedMandalIdSet.has(village.mandalId)) return
    setExcludedVillageIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    )
  }

  function selectManyVillages(ids: string[]) {
    setExtraVillageIds((current) => Array.from(new Set([...current, ...ids])))
  }

  function clearSelection() {
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
  }

  function focusMandal(id: string) {
    const mandal = mandalById.get(id)
    if (!mandal) return
    if (acFilter !== 'all' && mandal.acId !== acFilter) {
      setAcFilter(mandal.acId)
      setMandalFilter('all')
    }
    setFocus({ kind: 'mandal', id, nonce: Date.now() })
  }

  function focusVillage(id: string) {
    const village = villageById.get(id)
    if (!village) return
    if (acFilter !== 'all' && village.acId !== acFilter) {
      setAcFilter(village.acId)
      setMandalFilter('all')
    }
    setFocus({ kind: 'village', id, nonce: Date.now() })
  }

  function focusAc(id: string) {
    setFocus({ kind: 'ac', id, nonce: Date.now() })
  }

  function applyReallocation(targetAcId: string, targetMandalId: string) {
    if (!sandboxVillages.length) return
    setAllocations((current) => {
      const next: AllocationMap = { ...current }
      for (const village of sandboxVillages) {
        next[village.id] = { acId: targetAcId, mandalId: targetMandalId }
      }
      return next
    })
    // Jump the live summary to the receiving AC so the new totals are immediately visible.
    setSelectedMandalIds([])
    setExcludedVillageIds([])
    setExtraVillageIds([])
    setMandalFilter('all')
    setAcFilter(targetAcId)
    if (districtFilter !== 'all') {
      const target = acById.get(targetAcId)
      if (!target?.districts.includes(districtFilter)) setDistrictFilter('all')
    }
    setFocus({ kind: 'ac', id: targetAcId, nonce: Date.now() })
  }

  function resetScenario() {
    setAllocations({})
  }

  function openAudit() {
    setActiveTab('audit')
    window.requestAnimationFrame(() => {
      document.getElementById('data-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function exportMandalRows(rows: Mandal[], label: string) {
    if (!rows.length) return
    downloadCsv(`adilabad-${label}-${todayStamp()}.csv`, rows, mandalExportColumns)
  }

  function exportVillageRows(rows: Village[], label: string) {
    if (!rows.length) return
    downloadCsv(`adilabad-${label}-${todayStamp()}.csv`, rows, villageExportColumns)
  }

  function exportScenarioRows() {
    const rows = data.villages
      .filter((village) => allocations[village.id])
      .map((village) => {
        const allocation = allocations[village.id]
        return {
          ...village,
          targetAc: acById.get(allocation.acId)?.name ?? allocation.acId,
          targetMandal: mandalById.get(allocation.mandalId)?.name ?? allocation.mandalId,
        }
      })
    if (!rows.length) return
    downloadCsv(`adilabad-reallocation-scenario-${todayStamp()}.csv`, rows, [
      ...villageExportColumns,
      { key: 'target_ac', label: 'Scenario target AC', value: (row) => row.targetAc },
      { key: 'target_mandal', label: 'Scenario target mandal', value: (row) => row.targetMandal },
    ])
  }

  function handleExportSelection() {
    const extraVillageIdSet = new Set(extraVillageIds)
    const extraVillageRows = data.villages.filter((village) => extraVillageIdSet.has(village.id))
    if (selectionMode === 'mixed') {
      if (workspaceActive) {
        exportVillageRows(sandboxVillages, 'combined-sandbox')
      } else {
        exportVillageRows(filteredVillages, 'filtered-villages')
      }
      return
    }
    if (selectionMode === 'village') {
      if (extraVillageRows.length) {
        exportVillageRows(extraVillageRows, 'extra-villages')
      } else {
        exportVillageRows(filteredVillages, 'filtered-villages')
      }
      return
    }
    if (selectedMandals.length) {
      exportMandalRows(selectedMandals, 'selected-mandals')
    } else {
      exportMandalRows(filteredMandals, 'filtered-mandals')
    }
  }

  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <Header onOpenAudit={openAudit} />

      <KpiStrip scope={kpiScope} aggregate={aggregate} scenarioActive={scenarioActive} />

      <div className="mx-auto mt-3 flex w-full max-w-[1800px] items-start gap-2 px-4 sm:px-6">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" />
        <p className="text-[10.5px] leading-4 text-ink-400">
          <span className="font-semibold text-ink-600">Baseline disclosure:</span> all demographic figures are 2011 Census
          baseline values used for 2026 delimitation analysis — not 2026 projections. Scope is the undivided-Adilabad
          region: the four full successor districts and all ten ACs inside them. Every AC lies wholly inside the region, so
          ECI 2023 and SSR-2025 electors and votes are official whole-AC totals, not apportioned estimates. Any reallocation
          sandbox is a live what-if — it never rewrites the source data.
        </p>
      </div>

      <main className="mx-auto w-full max-w-[1800px] px-4 pt-3 sm:px-6">
        <div className="grid gap-3 xl:h-[760px] xl:grid-cols-[304px_minmax(0,1fr)_390px]">
          <FilterPanel
            constituencies={data.constituencies}
            districts={data.district.districts}
            mandals={data.mandals}
            filteredMandals={filteredMandals}
            villages={data.villages}
            filteredVillages={filteredVillages}
            selectedVillageIds={extraVillageIds}
            excludedVillageIds={excludedVillageIds}
            selectedMandalIds={selectedMandalIds}
            selectionMode={selectionMode}
            mixedList={mixedList}
            districtFilter={districtFilter}
            acFilter={acFilter}
            mandalFilter={mandalFilter}
            acOptions={acOptions}
            mandalOptions={mandalOptions}
            search={search}
            layers={layers}
            scenarioMovedCount={scenario.movedVillageCount}
            onDistrictFilter={applyDistrictFilter}
            onAcFilter={applyAcFilter}
            onMandalFilter={applyMandalFilter}
            onSearch={setSearch}
            onSelectionMode={changeSelectionMode}
            onMixedList={setMixedList}
            onToggleMandal={toggleMandal}
            onToggleVillage={toggleExtraVillage}
            onSelectMany={selectManyMandals}
            onSelectManyVillages={selectManyVillages}
            onToggleExcludedVillage={toggleExcludedVillage}
            onClearSelection={clearSelection}
            onResetFilters={resetFilters}
            onResetScenario={resetScenario}
            onFocusMandal={focusMandal}
            onFocusVillage={focusVillage}
            onToggleLayer={(key: LayerKey, value: boolean) =>
              setLayers((current) => ({ ...current, [key]: value }))
            }
            onExport={handleExportSelection}
          />

          <div className="order-1 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card xl:order-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Spatial view</h2>
                <Badge tone="outline">
                  <Database className="h-3 w-3" />
                  WGS84 · {data.mandals.length} mandals · {data.villages.length} villages
                </Badge>
                {scenarioActive ? (
                  <Badge tone="gold">
                    <Sparkles className="h-3 w-3" />
                    {scenario.movedVillageCount} reallocated
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                {(workspaceActive && sandboxVillages.length > 0) ? (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-2 py-1 text-[10px] font-semibold text-[#7c5a12] hover:bg-gold-500/20"
                  >
                    <Sparkles className="h-3 w-3" />
                    {selectionMode === 'village'
                      ? `${extraVillageIds.length} added`
                      : selectionMode === 'mixed'
                        ? `${selectedMandalIds.length} mandals + ${sandboxVillages.length} villages`
                        : `${selectedMandalIds.length} selected`}
                    <X className="h-3 w-3" />
                  </button>
                ) : (
                  <span className="hidden items-center gap-1 text-[10px] text-ink-400 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Click a {selectionMode === 'village' ? 'village' : 'mandal'} to build a sandbox
                  </span>
                )}
              </div>
            </div>
            <div className="min-h-[520px] flex-1">
              <MapView
                selectedIds={selectedMandalIds}
                selectedVillageIds={extraVillageIds}
                allocations={allocations}
                selectionMode={selectionMode}
                pickMode={selectionMode === 'mixed' ? mixedList : selectionMode}
                districtFilter={districtFilter}
                acFilter={acFilter}
                mandalFilter={mandalFilter}
                layers={layers}
                basemap={basemap}
                focus={focus}
                fullscreen={mapFullscreen}
                onToggleMandal={toggleMandal}
                onToggleVillage={toggleExtraVillage}
                onBasemapChange={setBasemap}
                onToggleFullscreen={() => setMapFullscreen((current) => !current)}
              />
            </div>
          </div>

          <Inspector
            scope={scope}
            aggregate={aggregate}
            scenario={scenario}
            scenarioActive={scenarioActive}
            allocations={allocations}
            selectedVillages={sandboxVillages}
            onApplyReallocation={applyReallocation}
            onResetScenario={resetScenario}
            onExportScenario={exportScenarioRows}
            onRemoveMandal={removeMandal}
            onRemoveVillage={toggleExcludedVillage}
            onClearSelection={clearSelection}
            onFocusMandal={focusMandal}
            onFocusVillage={focusVillage}
            onFocusAc={focusAc}
            onExportSelection={handleExportSelection}
            onOpenAudit={openAudit}
          />
        </div>

        <DataTabs
          activeTab={activeTab}
          onTabChange={setActiveTab}
          acFilter={acFilter}
          districtFilter={districtFilter}
          onAcFilter={applyAcFilter}
        />
      </main>

      <footer className="border-t border-ink-200/70 bg-white">
        <div className="mx-auto flex max-w-[1800px] flex-col gap-1.5 px-4 py-4 text-[10px] leading-4 text-ink-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            <span className="font-semibold text-ink-600">Sources:</span> Census of India 2011 (undivided-Adilabad village,
            mandal and urban-town totals), ECI Detailed Results 2023, CEO Telangana SSR-2025 roll summary, TGRAC 4-district
            village/mandal/district layers and Datameet Assembly boundaries. Basemaps: CARTO and Esri World Imagery — no API
            keys.
          </p>
          <p className="shrink-0">
            Generated {new Date(data.meta.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}{' '}
            · 2011 baseline / 2026 analysis
          </p>
        </div>
      </footer>
    </div>
  )
}
