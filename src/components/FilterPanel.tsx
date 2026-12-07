import { Check, Crosshair, Download, Filter, MapPin, RotateCcw, Search, Trees, X } from 'lucide-react'
import type { Constituency, LayerKey, LayerVisibility, Mandal, Village } from '../types'
import { acColors, acShortName, layerLabels } from '../lib/data'
import { formatNumber } from '../lib/format'
import { Badge, CountBadge, SectionLabel, Switch } from './ui'

export type SelectionMode = 'mandal' | 'village' | 'mixed'

interface FilterPanelProps {
  constituencies: Constituency[]
  districts: string[]
  mandals: Mandal[]
  filteredMandals: Mandal[]
  selectedMandalIds: string[]
  excludedVillageIds: string[]
  villages: Village[]
  filteredVillages: Village[]
  selectedVillageIds: string[]
  selectionMode: SelectionMode
  mixedList: 'mandal' | 'village'
  districtFilter: string
  acFilter: string
  mandalFilter: string
  acOptions: Constituency[]
  mandalOptions: Mandal[]
  search: string
  layers: LayerVisibility
  scenarioMovedCount: number
  onDistrictFilter: (id: string) => void
  onAcFilter: (id: string) => void
  onMandalFilter: (id: string) => void
  onSearch: (value: string) => void
  onSelectionMode: (mode: SelectionMode) => void
  onMixedList: (list: 'mandal' | 'village') => void
  onToggleMandal: (id: string) => void
  onToggleVillage: (id: string) => void
  onToggleExcludedVillage: (id: string) => void
  onSelectMany: (ids: string[]) => void
  onSelectManyVillages: (ids: string[]) => void
  onClearSelection: () => void
  onResetFilters: () => void
  onResetScenario: () => void
  onFocusMandal: (id: string) => void
  onFocusVillage: (id: string) => void
  onToggleLayer: (key: LayerKey, value: boolean) => void
  onExport: () => void
}

function boundaryBadge(village: Village) {
  if (village.geometryStatus === 'matched') return null
  if (village.geometryStatus === 'alias') {
    return <Badge tone="amber">Name variant</Badge>
  }
  if (village.geometryStatus === 'urban-no-polygon') {
    return <Badge tone="slate">Urban town</Badge>
  }
  return <Badge tone="red">No polygon</Badge>
}

export function FilterPanel({
  constituencies,
  districts,
  mandals,
  filteredMandals,
  selectedMandalIds,
  excludedVillageIds,
  villages,
  filteredVillages,
  selectedVillageIds,
  selectionMode,
  mixedList,
  districtFilter,
  acFilter,
  mandalFilter,
  acOptions,
  mandalOptions,
  search,
  layers,
  scenarioMovedCount,
  onDistrictFilter,
  onAcFilter,
  onMandalFilter,
  onSearch,
  onSelectionMode,
  onMixedList,
  onToggleMandal,
  onToggleVillage,
  onToggleExcludedVillage,
  onSelectMany,
  onSelectManyVillages,
  onClearSelection,
  onResetFilters,
  onResetScenario,
  onFocusMandal,
  onFocusVillage,
  onToggleLayer,
  onExport,
}: FilterPanelProps) {
  const selectClass =
    'w-full appearance-none rounded-lg border border-ink-200 bg-white py-1.5 pl-2.5 pr-7 text-[11.5px] font-medium text-ink-800 outline-none transition-colors hover:border-ink-300 focus:border-ink-500'
  const isVillageMode = selectionMode === 'village'
  const isMixedMode = selectionMode === 'mixed'
  const showVillageList = isVillageMode || (isMixedMode && mixedList === 'village')
  const splitMandals = mandals.filter((mandal) => mandal.splitAcNames.length > 1)
  const allVisibleSelected =
    filteredMandals.length > 0 &&
    filteredMandals.every((mandal) => selectedMandalIds.includes(mandal.id))
  const selectableVillages = filteredVillages.filter(
    (village) => village.geometryStatus === 'matched' || village.geometryStatus === 'alias',
  )
  const selectedMandalSet = new Set(selectedMandalIds)
  const excludedVillageSet = new Set(excludedVillageIds)
  const extraVillageSet = new Set(selectedVillageIds)
  const villageByIdLocal = new Map<string, Village>(villages.map((village) => [village.id, village]))
  const workspaceIds = new Set<string>()
  for (const village of villages) {
    const inSelectedMandal = selectedMandalSet.has(village.mandalId)
    if ((inSelectedMandal && !excludedVillageSet.has(village.id)) || extraVillageSet.has(village.id)) {
      workspaceIds.add(village.id)
    }
  }
  const allVisibleVillagesSelected =
    selectableVillages.length > 0 &&
    selectableVillages.every((village) => workspaceIds.has(village.id))
  // Workspace village count: whole selected mandals minus exclusions, plus extras.
  const workspaceVillageCount = villages.reduce((total, village) => {
    const inSelectedMandal = selectedMandalSet.has(village.mandalId)
    const included =
      (inSelectedMandal && !excludedVillageSet.has(village.id)) || extraVillageSet.has(village.id)
    return included ? total + 1 : total
  }, 0)
  const selectedCount = isMixedMode
    ? selectedMandalIds.length + workspaceVillageCount
    : isVillageMode
      ? selectedVillageIds.length
      : selectedMandalIds.length

  function toggleWorkspaceVillage(id: string) {
    const village = villageByIdLocal.get(id)
    if (!village) return
    const inSelectedMandal = selectedMandalSet.has(village.mandalId)
    if (workspaceIds.has(id)) {
      // Currently in the workspace: remove it (exclude from mandal, or drop the extra).
      inSelectedMandal ? onToggleExcludedVillage(id) : onToggleVillage(id)
    } else if (inSelectedMandal) {
      // Inside a selected mandal but excluded: un-exclude it back into the baseline.
      onToggleExcludedVillage(id)
    } else {
      // Cross-mandal addition: add as an extra village.
      onToggleVillage(id)
    }
  }
  // Keep the DOM light on low-end phones; search narrows the list and selection still uses the full filtered set.
  const renderedVillages = filteredVillages.slice(0, 300)

  return (
    <aside className="order-2 flex min-h-0 flex-col gap-3 xl:order-1">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-ink-400" />
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Scope &amp; filters</h2>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-semibold text-ink-400 transition-colors hover:bg-ink-50 hover:text-ink-700"
          >
            <RotateCcw className="h-3 w-3" />
            Reset all
          </button>
        </div>

        <div className="space-y-2.5 border-b border-ink-100 px-4 py-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Cascading geography</SectionLabel>
            <CountBadge>{filteredMandals.length} mandals</CountBadge>
          </div>

          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">
              <span>1 · District</span>
              <span className="font-medium normal-case tracking-normal text-ink-300">{districts.length} in region</span>
            </span>
            <select
              value={districtFilter}
              onChange={(event) => onDistrictFilter(event.target.value)}
              className={selectClass}
              aria-label="Filter by district"
            >
              <option value="all">All 4 districts</option>
              {districts.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">
              <span>2 · Assembly segment</span>
              <span className="font-medium normal-case tracking-normal text-ink-300">{acOptions.length} available</span>
            </span>
            <select
              value={acFilter}
              onChange={(event) => onAcFilter(event.target.value)}
              className={selectClass}
              aria-label="Filter by Assembly Constituency"
            >
              <option value="all">All Assembly segments</option>
              {acOptions.map((ac) => (
                <option key={ac.id} value={ac.id}>
                  {ac.name} · {ac.reservation || 'General'}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">
              <span>3 · Mandal</span>
              <span className="font-medium normal-case tracking-normal text-ink-300">{mandalOptions.length} available</span>
            </span>
            <select
              value={mandalFilter}
              onChange={(event) => onMandalFilter(event.target.value)}
              className={selectClass}
              aria-label="Filter by mandal"
            >
              <option value="all">All mandals</option>
              {mandalOptions.map((mandal) => (
                <option key={mandal.id} value={mandal.id}>
                  {mandal.name} · {acShortName(mandal.acId)}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-lg border border-ink-100 bg-ink-50/70 px-2.5 py-2">
            <p className="text-[10px] leading-4 text-ink-500">
              {mandalFilter !== 'all' ? (
                <>
                  Focused on <span className="font-semibold text-ink-800">{mandalOptions.find((mandal) => mandal.id === mandalFilter)?.name}</span>{' '}
                  mandal. The village list below is narrowed to it.
                </>
              ) : acFilter !== 'all' ? (
                <>
                  Scoped to <span className="font-semibold text-ink-800">{constituencies.find((ac) => ac.id === acFilter)?.name}</span>.
                  Choose a mandal to narrow to villages.
                </>
              ) : districtFilter !== 'all' ? (
                <>
                  Scoped to <span className="font-semibold text-ink-800">{districtFilter}</span> district. Choose an Assembly
                  segment or mandal to continue.
                </>
              ) : (
                <>Adilabad Region — the four full successor districts. Drill down district → Assembly segment → mandal → village, or pick any level directly.</>
              )}
            </p>
          </div>

          {scenarioMovedCount > 0 ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold leading-4 text-[#7c5a12]">
                Reallocation scenario live · {scenarioMovedCount} village{scenarioMovedCount === 1 ? '' : 's'} moved
              </p>
              <button
                type="button"
                onClick={onResetScenario}
                className="shrink-0 rounded-md border border-gold-500/40 bg-white px-1.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#7c5a12] transition-colors hover:bg-gold-500/15"
              >
                Reset
              </button>
            </div>
          ) : null}
        </div>

        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>Selection granularity</SectionLabel>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onSelectionMode('mandal')}
              className={
                selectionMode === 'mandal'
                  ? 'flex items-center justify-center gap-1 rounded-lg border border-ink-800 bg-ink-900 px-1.5 py-1.5 text-[9.5px] font-semibold text-white'
                  : 'flex items-center justify-center gap-1 rounded-lg border border-ink-200 bg-white px-1.5 py-1.5 text-[9.5px] font-semibold text-ink-500 hover:bg-ink-50'
              }
            >
              <MapPin className="h-3 w-3" />
              Mandal
            </button>
            <button
              type="button"
              onClick={() => onSelectionMode('village')}
              className={
                selectionMode === 'village'
                  ? 'flex items-center justify-center gap-1 rounded-lg border border-ink-800 bg-ink-900 px-1.5 py-1.5 text-[9.5px] font-semibold text-white'
                  : 'flex items-center justify-center gap-1 rounded-lg border border-ink-200 bg-white px-1.5 py-1.5 text-[9.5px] font-semibold text-ink-500 hover:bg-ink-50'
              }
            >
              <Trees className="h-3 w-3" />
              Village
            </button>
            <button
              type="button"
              onClick={() => onSelectionMode('mixed')}
              className={
                selectionMode === 'mixed'
                  ? 'flex items-center justify-center gap-1 rounded-lg border border-ink-800 bg-ink-900 px-1.5 py-1.5 text-[9.5px] font-semibold text-white'
                  : 'flex items-center justify-center gap-1 rounded-lg border border-ink-200 bg-white px-1.5 py-1.5 text-[9.5px] font-semibold text-ink-500 hover:bg-ink-50'
              }
            >
              <MapPin className="h-2.5 w-2.5" />
              <Trees className="h-2.5 w-2.5" />
              Both
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-ink-400">
            {isMixedMode
              ? 'Pick whole mandals in the mandal list, then switch to the village list (or tap villages on the map) to add extra villages from other mandals. Both stay in one sandbox, ready to move together.'
              : isVillageMode
                ? 'Click village polygons on the map or pick them below. Election results stay at parent-AC level.'
                : 'Click mandals on the map or pick them below to build a combined sandbox.'}
          </p>
          {isMixedMode ? (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onMixedList('mandal')}
                className={
                  mixedList === 'mandal'
                    ? 'rounded-md border border-ink-300 bg-white px-2 py-1 text-[9.5px] font-bold text-ink-800 shadow-sm'
                    : 'rounded-md border border-ink-200 bg-ink-50 px-2 py-1 text-[9.5px] font-semibold text-ink-400 hover:bg-white'
                }
              >
                Pick whole mandals ({selectedMandalIds.length})
              </button>
              <button
                type="button"
                onClick={() => onMixedList('village')}
                className={
                  mixedList === 'village'
                    ? 'rounded-md border border-ink-300 bg-white px-2 py-1 text-[9.5px] font-bold text-ink-800 shadow-sm'
                    : 'rounded-md border border-ink-200 bg-ink-50 px-2 py-1 text-[9.5px] font-semibold text-ink-400 hover:bg-white'
                }
              >
                Add villages ({workspaceVillageCount})
              </button>
            </div>
          ) : null}
        </div>

        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>Map layers</SectionLabel>
          <div className="mt-1 divide-y divide-ink-100/80">
            {layerLabels.map((layer) => (
              <Switch
                key={layer.key}
                label={layer.label}
                note={layer.note}
                checked={layers[layer.key]}
                disabled={layer.disabled}
                onChange={(value) => onToggleLayer(layer.key, value)}
              />
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-4 text-ink-400">
            Forest and river switches are shown disabled because no natural-boundary vector file was supplied.{' '}
            {splitMandals.length
              ? `${splitMandals.map((mandal) => mandal.name).join(', ')} span two ACs and are coloured by their majority AC.`
              : ''}
          </p>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-4 pt-3">
            <div className="flex items-center gap-2">
              <SectionLabel>{showVillageList ? 'Villages' : 'Mandals'}</SectionLabel>
              <CountBadge>{showVillageList ? filteredVillages.length : filteredMandals.length}</CountBadge>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  showVillageList
                    ? onSelectManyVillages(selectableVillages.map((village) => village.id))
                    : onSelectMany(filteredMandals.map((mandal) => mandal.id))
                }
                className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-ink-500 transition-colors hover:bg-ink-50 hover:text-ink-800"
              >
                {showVillageList
                  ? allVisibleVillagesSelected
                    ? 'All selected'
                    : 'Select visible'
                  : allVisibleSelected
                    ? 'All selected'
                    : 'Select visible'}
              </button>
              {selectedCount > 0 ? (
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div className="px-4 pb-2 pt-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder={showVillageList ? `Search ${villages.length} villages…` : `Search ${mandals.length} mandals…`}
                aria-label={showVillageList ? 'Search villages' : 'Search mandals'}
                className="w-full rounded-lg border border-ink-200 bg-ink-50/60 py-1.5 pl-8 pr-7 text-[11.5px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400 focus:bg-white"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => onSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-[340px] min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:thin] xl:max-h-none">
            {showVillageList ? (
              filteredVillages.length === 0 ? (
                <div className="mx-2 mt-2 rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-3 py-6 text-center">
                  <p className="text-[11.5px] font-semibold text-ink-500">No villages match this filter</p>
                  <button
                    type="button"
                    onClick={() => onSearch('')}
                    className="mt-2 text-[10.5px] font-semibold text-ink-700 underline decoration-ink-300 underline-offset-2"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {renderedVillages.map((village) => {
                    const inWorkspace = workspaceIds.has(village.id)
                    const inSelectedMandal = selectedMandalSet.has(village.mandalId)
                    const excluded = excludedVillageSet.has(village.id)
                    const isExtra = extraVillageSet.has(village.id)
                    const selectable =
                      village.geometryStatus === 'matched' || village.geometryStatus === 'alias'
                    const baselineIncluded = inSelectedMandal && !excluded
                    return (
                      <li key={village.id}>
                        <div
                          className={
                            inWorkspace
                              ? 'group flex items-center gap-2 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2 py-1.5'
                              : selectable
                                ? 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:bg-ink-50'
                                : 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 opacity-60'
                          }
                        >
                          <label
                            className={
                              selectable
                                ? 'flex min-w-0 flex-1 cursor-pointer items-center gap-2.5'
                                : 'flex min-w-0 flex-1 cursor-not-allowed items-center gap-2.5'
                            }
                          >
                            <input
                              type="checkbox"
                              checked={inWorkspace}
                              disabled={!selectable}
                              onChange={() => toggleWorkspaceVillage(village.id)}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={
                                inWorkspace
                                  ? 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-gold-500 bg-gold-500 text-white'
                                  : 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-ink-300 bg-white text-transparent transition-colors group-hover:border-ink-400'
                              }
                            >
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-[11.5px] font-semibold text-ink-800">
                                  {village.name}
                                </span>
                                {boundaryBadge(village)}
                                {excluded ? (
                                  <Badge tone="slate" className="ml-1">Excluded</Badge>
                                ) : null}
                                {isExtra ? <Badge tone="gold" className="ml-1">Added</Badge> : null}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-400">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: acColors[village.acId] }}
                                />
                                <span className="truncate">{village.mandalName}</span>
                                {inSelectedMandal && !isExtra ? (
                                  <>
                                    <span className="text-ink-300">·</span>
                                    <span className="text-[10px] text-ink-400">
                                      {baselineIncluded ? 'in mandal' : 'excluded'}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-ink-300">·</span>
                                    <span className="tabular-nums text-[10px] text-ink-400">
                                      {formatNumber(village.population)}
                                    </span>
                                  </>
                                )}
                              </span>
                            </span>
                          </label>
                          {village.bbox ? (
                            <button
                              type="button"
                              onClick={() => onFocusVillage(village.id)}
                              aria-label={`Zoom to ${village.name}`}
                              title={`Zoom to ${village.name}`}
                              className="rounded p-1 text-ink-300 opacity-0 transition-all hover:bg-white hover:text-ink-700 focus:opacity-100 group-hover:opacity-100"
                            >
                              <Crosshair className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                  {filteredVillages.length > renderedVillages.length ? (
                    <li className="px-2 py-2 text-center text-[10px] text-ink-400">
                      Showing first {renderedVillages.length} of {filteredVillages.length.toLocaleString('en-IN')} villages — search to narrow the list.
                    </li>
                  ) : null}
                </ul>
              )
            ) : filteredMandals.length === 0 ? (
              <div className="mx-2 mt-2 rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-3 py-6 text-center">
                <p className="text-[11.5px] font-semibold text-ink-500">No mandals match this filter</p>
                <button
                  type="button"
                  onClick={() => onSearch('')}
                  className="mt-2 text-[10.5px] font-semibold text-ink-700 underline decoration-ink-300 underline-offset-2"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {filteredMandals.map((mandal) => {
                  const selected = selectedMandalIds.includes(mandal.id)
                  return (
                    <li key={mandal.id}>
                      <div
                        className={
                          selected
                            ? 'group flex items-center gap-2 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2 py-1.5'
                            : 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:bg-ink-50'
                        }
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => onToggleMandal(mandal.id)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={
                              selected
                                ? 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-gold-500 bg-gold-500 text-white'
                                : 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-ink-300 bg-white text-transparent transition-colors group-hover:border-ink-400'
                            }
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[11.5px] font-semibold text-ink-800">{mandal.name}</span>
                              {mandal.splitAcNames.length ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                                  title={`Spans ${mandal.splitAcNames.join(' and ')}`}
                                />
                              ) : null}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-400">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: acColors[mandal.acId] }}
                              />
                              {acShortName(mandal.acId)}
                              <span className="text-ink-300">·</span>
                              <span className="tabular-nums">{formatNumber(mandal.population)}</span>
                            </span>
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => onFocusMandal(mandal.id)}
                          aria-label={`Zoom to ${mandal.name}`}
                          title={`Zoom to ${mandal.name}`}
                          className="rounded p-1 text-ink-300 opacity-0 transition-all hover:bg-white hover:text-ink-700 focus:opacity-100 group-hover:opacity-100"
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-ink-100 bg-ink-50/40 px-4 py-3">
            <button
              type="button"
              onClick={onExport}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={
                showVillageList
                  ? selectedVillageIds.length === 0 && workspaceVillageCount === 0 && filteredVillages.length === 0
                  : selectedMandalIds.length === 0 && workspaceVillageCount === 0 && filteredMandals.length === 0
              }
            >
              <Download className="h-3.5 w-3.5" />
              {isMixedMode
                ? selectedMandalIds.length > 0 || workspaceVillageCount > 0
                  ? `Export sandbox · ${selectedMandalIds.length} mandal${selectedMandalIds.length === 1 ? '' : 's'} + ${workspaceVillageCount} village${workspaceVillageCount === 1 ? '' : 's'}`
                  : `Export ${filteredVillages.length} filtered villages`
                : isVillageMode
                  ? selectedVillageIds.length > 0
                    ? `Export ${selectedVillageIds.length} village${selectedVillageIds.length === 1 ? '' : 's'}`
                    : `Export ${filteredVillages.length} filtered village${filteredVillages.length === 1 ? '' : 's'}`
                  : selectedMandalIds.length > 0
                    ? `Export ${selectedMandalIds.length} selected mandal${selectedMandalIds.length === 1 ? '' : 's'}`
                    : `Export ${filteredMandals.length} filtered mandal${filteredMandals.length === 1 ? '' : 's'}`}
            </button>
            <div className="mt-2 flex items-center justify-between text-[10px] text-ink-400">
              <span>{selectedCount} selected on map</span>
              <Badge tone="outline">CSV · raw values</Badge>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
