import { ArrowUpRight, Building2, Download, Info, Landmark, Layers3, MapPin, Users, X } from 'lucide-react'
import type { Aggregate } from '../lib/aggregate'
import { aggregateDemographics, bcGroupOrder, bcGroupLabels, religionTotal, socialTotal } from '../lib/demographics'
import type { Constituency, Mandal, Village } from '../types'
import { acById, acColors, acShortName, data, mandalById, partyColors } from '../lib/data'
import type { AllocationMap } from '../lib/electorate'
import type { ScenarioModel } from '../lib/scenario'
import { formatNumber, formatPct, pctOf } from '../lib/format'
import { Badge, InfoNote, PartyBadge, ProportionBar, SectionLabel, Stat } from './ui'
import { ProbableConstituency } from './ProbableConstituency'
import { ReallocationPanel } from './ReallocationPanel'

export type InspectorScope =
  | { kind: 'district' }
  | { kind: 'area'; district: string; mandals: Mandal[] }
  | { kind: 'mandal'; mandal: Mandal }
  | { kind: 'ac'; ac: Constituency }
  | { kind: 'selection'; mandals: Mandal[] }
  | { kind: 'villageSelection'; villages: Village[] }
  | { kind: 'combined'; mandals: Mandal[]; villages: Village[] }

interface InspectorProps {
  scope: InspectorScope
  aggregate: Aggregate
  scenario: ScenarioModel
  scenarioActive: boolean
  allocations: AllocationMap
  selectedVillages: Village[]
  onApplyReallocation: (acId: string, mandalId: string) => void
  onResetScenario: () => void
  onExportScenario: () => void
  onRemoveMandal: (id: string) => void
  onRemoveVillage: (id: string) => void
  onClearSelection: () => void
  onFocusMandal: (id: string) => void
  onFocusVillage: (id: string) => void
  onFocusAc: (id: string) => void
  onExportSelection: () => void
  onOpenAudit: () => void
}

function CompositionRow({
  label,
  value,
  total,
  color,
}: {
  label: string
  value: number
  total: number
  color: string
}) {
  const share = pctOf(value, total)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold text-ink-700">{label}</span>
        <span className="tabular-nums text-ink-500">
          {formatNumber(value)} <span className="text-ink-400">· {formatPct(share, 1)}</span>
        </span>
      </div>
      <ProportionBar value={share} color={color} height="h-1.5" />
    </div>
  )
}

export function Inspector({
  scope,
  aggregate,
  scenario,
  scenarioActive,
  allocations,
  selectedVillages,
  onApplyReallocation,
  onResetScenario,
  onExportScenario,
  onRemoveMandal,
  onRemoveVillage,
  onClearSelection,
  onFocusMandal,
  onFocusVillage,
  onFocusAc,
  onExportSelection,
  onOpenAudit,
}: InspectorProps) {
  const isDistrict = scope.kind === 'district'
  const isArea = scope.kind === 'area'
  const isMandalScope = scope.kind === 'mandal'
  const isAc = scope.kind === 'ac'
  const isVillageSelection = scope.kind === 'villageSelection'
  const isCombined = scope.kind === 'combined'
  const selection =
    scope.kind === 'selection'
      ? scope.mandals
      : scope.kind === 'area'
        ? scope.mandals
        : scope.kind === 'mandal'
          ? [scope.mandal]
          : scope.kind === 'combined'
            ? scope.mandals
            : []
  const villageSelection =
    scope.kind === 'villageSelection' ? scope.villages : scope.kind === 'combined' ? scope.villages : []
  const singleMandal = selection.length === 1 ? selection[0] : null
  const singleVillage = villageSelection.length === 1 ? villageSelection[0] : null
  const profile = villageSelection.length > 0 ? aggregateDemographics(villageSelection) : null
  const ac = isAc
    ? scope.ac
    : singleMandal
      ? acById.get(singleMandal.acId)
      : singleVillage
        ? acById.get(singleVillage.acId)
        : null

  const title = isDistrict
    ? 'Adilabad Region · 4 districts'
    : isArea
      ? scope.district
      : isMandalScope
        ? scope.mandal.name
        : isAc
          ? scope.ac.name
          : isCombined
            ? `${selection.length} mandal${selection.length === 1 ? '' : 's'} + ${villageSelection.length} village${villageSelection.length === 1 ? '' : 's'}`
            : isVillageSelection
              ? singleVillage
                ? singleVillage.name
                : `${villageSelection.length} villages selected`
              : singleMandal
                ? singleMandal.name
                : `${selection.length} mandals selected`
  const eyebrow = isDistrict
    ? 'Region profile'
    : isArea
      ? 'District scope'
      : isMandalScope
        ? 'Mandal profile'
        : isAc
          ? 'Assembly Constituency'
          : isCombined
            ? 'Combined sandbox'
            : isVillageSelection
              ? singleVillage
                ? 'Village profile'
                : 'Multi-village sandbox'
              : singleMandal
                ? 'Mandal profile'
                : 'Multi-mandal sandbox'
  const scopeBadge = isDistrict
    ? 'Region'
    : isArea
      ? 'District'
      : isMandalScope
        ? 'Mandal'
        : isAc
          ? 'AC'
          : isCombined
            ? 'Combined'
            : isVillageSelection
              ? singleVillage
                ? 'Village'
                : 'Villages'
              : singleMandal
                ? 'Mandal'
                : 'Combined'

  const townMandalIds = new Set([
    ...selection.map((mandal) => mandal.id),
    ...villageSelection.map((village) => village.mandalId),
  ])

  const activeTowns = isDistrict
    ? data.urbanTowns
    : isAc
      ? data.urbanTowns.filter((town) => town.assemblyConstituency === scope.ac.name)
      : isVillageSelection
        ? []
        : data.urbanTowns.filter((town) => townMandalIds.has(town.mandalId))

  const scopeAcIds = Array.from(
    new Set(
      isVillageSelection || isCombined
        ? villageSelection.map((village) => village.acId)
        : selection.map((mandal) => mandal.acId),
    ),
  )
  const splitMandals = Array.from(
    new Set(
      (isVillageSelection || isCombined
        ? villageSelection
            .map((village) => mandalById.get(village.mandalId))
            .filter((mandal): mandal is Mandal => Boolean(mandal))
        : selection
      )
        .filter((mandal) => mandal.splitAcNames.length > 1)
        .map((mandal) => `${mandal.name} (${mandal.splitAcNames.join(' / ')})`),
    ),
  )
  const roll = isDistrict ? data.district.electors2024 : isAc ? scope.ac.electors2024 : null

  return (
    <aside className="order-3 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card">
      <div className="flex items-start justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Info className="h-3.5 w-3.5 text-ink-400" />
          <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Inspector</h2>
        </div>
        <div className="flex items-center gap-1">
          {scenarioActive ? <Badge tone="gold">Scenario</Badge> : null}
          <Badge tone={isDistrict ? 'slate' : isAc ? 'blue' : 'gold'}>{scopeBadge}</Badge>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>{eyebrow}</SectionLabel>
          <div className="mt-1 flex items-start justify-between gap-2">
            <h3 className="font-display text-[20px] font-extrabold leading-6 tracking-tight text-ink-900">{title}</h3>
            {isAc ? (
              <button
                type="button"
                onClick={() => onFocusAc(scope.ac.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : singleMandal ? (
              <button
                type="button"
                onClick={() => onFocusMandal(singleMandal.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : singleVillage ? (
              <button
                type="button"
                onClick={() => onFocusVillage(singleVillage.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : !isDistrict ? (
              <button
                type="button"
                onClick={onClearSelection}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            ) : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-ink-400">
            {isDistrict ? (
              <>
                <span>Telangana, India</span>
                <span className="text-ink-300">·</span>
                <span>4 districts</span>
                <span className="text-ink-300">·</span>
                <span>10 ACs · 73 mandals</span>
              </>
            ) : isAc ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[scope.ac.id] }} />
                  {acShortName(scope.ac.id)} AC
                </span>
                <span className="text-ink-300">·</span>
                <span>{scope.ac.parliamentConstituency} PC</span>
                <span className="text-ink-300">·</span>
                <span>{scope.ac.mandalCount} mandals</span>
              </>
            ) : isArea ? (
              <>
                <span>{scope.district}</span>
                <span className="text-ink-300">·</span>
                <span>{scope.mandals.length} mandals</span>
                <span className="text-ink-300">·</span>
                <span>{new Set(scope.mandals.map((mandal) => mandal.acId)).size} ACs</span>
              </>
            ) : isVillageSelection || isCombined ? (
              <>
                <span>{singleVillage ? singleVillage.mandalName : `${new Set(villageSelection.map((village) => village.mandalId)).size} mandals`}</span>
                <span className="text-ink-300">·</span>
                <span>
                  {singleVillage
                    ? singleVillage.acName
                    : `${new Set(villageSelection.map((village) => village.acId)).size} ACs`}
                </span>
                <span className="text-ink-300">·</span>
                <span>{singleVillage ? singleVillage.district : '2011 Census'}</span>
                {isCombined ? (
                  <>
                    <span className="text-ink-300">·</span>
                    <span>{selection.length} whole mandals</span>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <span>{singleMandal ? singleMandal.acName : 'Multiple constituencies'}</span>
                <span className="text-ink-300">·</span>
                <span>{singleMandal ? singleMandal.district : `${new Set(selection.map((mandal) => mandal.district)).size} districts`}</span>
                <span className="text-ink-300">·</span>
                <span>2011 Census</span>
              </>
            )}
          </p>
          {isVillageSelection ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {villageSelection.map((village) => (
                <span
                  key={village.id}
                  className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-ink-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[village.acId] }} />
                  {village.name}
                  <button
                    type="button"
                    aria-label={`Remove ${village.name}`}
                    onClick={() => onRemoveVillage(village.id)}
                    className="rounded p-0.5 text-ink-400 hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : !isDistrict && !isAc ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {selection.map((mandal) => (
                <span
                  key={mandal.id}
                  className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-ink-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[mandal.acId] }} />
                  {mandal.name}
                  <button
                    type="button"
                    aria-label={`Remove ${mandal.name}`}
                    onClick={() => onRemoveMandal(mandal.id)}
                    className="rounded p-0.5 text-ink-400 hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              {isCombined ? (
                <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                  + {villageSelection.length} village{villageSelection.length === 1 ? '' : 's'} in sandbox
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-4 px-4 py-3">
          {scope.kind === 'selection' || isVillageSelection || isCombined || scenarioActive ? (
            <ReallocationPanel
              selectedVillages={selectedVillages}
              allocations={allocations}
              scenario={scenario}
              onApply={onApplyReallocation}
              onReset={onResetScenario}
              onClearSelection={onClearSelection}
              onExport={onExportScenario}
              onFocusAc={onFocusAc}
            />
          ) : null}

          {scope.kind === 'selection' ? (
            <ProbableConstituency units={selection} aggregate={aggregate} unitNoun="mandal" />
          ) : scope.kind === 'villageSelection' ? (
            <ProbableConstituency units={villageSelection} aggregate={aggregate} unitNoun="village" />
          ) : scope.kind === 'combined' ? (
            <ProbableConstituency units={villageSelection} aggregate={aggregate} unitNoun="village" />
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Population" value={formatNumber(aggregate.population)} sub="2011 Census baseline" />
            <Stat label="Urban / rural" value={formatPct(aggregate.urbanPct, 1)} sub={`${formatNumber(aggregate.urban)} urban`} />
            <Stat label="SC population" value={formatNumber(aggregate.sc)} sub={formatPct(aggregate.scPct)} />
            <Stat label="ST population" value={formatNumber(aggregate.st)} sub={formatPct(aggregate.stPct)} />
            <Stat label="SC + ST" value={formatNumber(aggregate.scSt)} sub={formatPct(aggregate.scStPct)} />
            <Stat
              label={isVillageSelection || isCombined ? 'Villages' : 'Mandals'}
              value={formatNumber(
                isVillageSelection || isCombined ? aggregate.villageCount : aggregate.mandalCount,
              )}
              sub={
                isVillageSelection
                  ? `${aggregate.mandalCount} parent mandals`
                  : isCombined
                    ? `${selection.length} whole mandals + extras`
                    : isDistrict
                      ? '73 mandals · 10 ACs · 4 districts'
                      : isArea
                        ? `${scope.mandals.length} mandals · ${new Set(scope.mandals.map((mandal) => mandal.acId)).size} ACs`
                        : isMandalScope
                          ? `${scope.mandal.acName} AC · ${scope.mandal.district}`
                          : 'in current scope'
              }
            />
          </div>

          <div className="space-y-2">
            <SectionLabel>Population composition</SectionLabel>
            <CompositionRow label="Scheduled Castes" value={aggregate.sc} total={aggregate.population} color="#2563eb" />
            <CompositionRow label="Scheduled Tribes" value={aggregate.st} total={aggregate.population} color="#0f766e" />
            <CompositionRow label="Urban population" value={aggregate.urban} total={aggregate.population} color="#d97706" />
            {aggregate.muslim !== null && aggregate.muslimPct !== null ? (
              <CompositionRow label="Muslim population" value={aggregate.muslim} total={aggregate.population} color="#dc2626" />
            ) : null}
          </div>

          {profile && (
            <div className="space-y-2">
              <SectionLabel>Community &amp; religion profile</SectionLabel>
              <div className="rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5">
                <p className="text-[10px] leading-4 text-ink-400">
                  {formatNumber(profile.records)} roll records enumerated across{' '}
                  {profile.villagesWithProfile} of {profile.villagesTotal} selected villages
                  ({formatNumber(profile.populationCovered)} of {formatNumber(profile.populationTotal)} people).
                  Source: Nirmal 2026 electoral-roll enumeration — Nirmal district only; uncovered villages are excluded,
                  not estimated. Shares below are of the enumerated records, not 2011 population.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Hindu', value: profile.religion.hindu, color: '#2563eb' },
                  { label: 'Muslim', value: profile.religion.muslim, color: '#dc2626' },
                  { label: 'Christian', value: profile.religion.christian, color: '#059669' },
                ].map((item) => (
                  <CompositionRow
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    total={religionTotal(profile.religion)}
                    color={item.color}
                  />
                ))}
                {[
                  { label: 'Scheduled Castes', value: profile.social.sc, color: '#2563eb' },
                  { label: 'Scheduled Tribes', value: profile.social.st, color: '#0f766e' },
                  { label: 'Hindu BC', value: profile.social.bcHindu, color: '#b45309' },
                  { label: 'Other categories', value: profile.social.oc, color: '#6b7280' },
                ].map((item) => (
                  <CompositionRow
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    total={socialTotal(profile.social)}
                    color={item.color}
                  />
                ))}
              </div>

              <div className="space-y-1">
                <SectionLabel>BC sub-caste groups</SectionLabel>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                  {bcGroupOrder.map((group) => {
                    const value = profile.bcGroups[group]
                    const share = profile.records ? (value / profile.records) * 100 : 0
                    return (
                      <div
                        key={group}
                        className="rounded-lg border border-ink-100 bg-white px-2 py-2"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">
                          {bcGroupLabels[group]}
                        </p>
                        <p className="text-[11px] font-semibold tabular-nums text-ink-800">
                          {formatNumber(value)}
                        </p>
                        <p className="text-[9px] text-ink-400">{formatPct(share, 1)}</p>
                      </div>
                    )
                  })}
                </div>
              </div>

              {profile.bcSubcastes.length > 0 ? (
                <div className="border-t border-ink-100 pt-2">
                  <button
                    type="button"
                    className="flex items-center gap-1 text-[10px] font-semibold text-ink-600 hover:text-ink-800"
                  >
                    <span aria-hidden="true">▾</span>
                    BC sub-caste detail ({profile.bcSubcastes.length} recorded)
                  </button>
                  <div className="mt-1.5 space-y-0.5 max-h-[320px] overflow-y-auto [scrollbar-width:thin]">
                    {profile.bcSubcastes.slice(0, 24).map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2 px-2 py-1 text-[10px]"
                      >
                        <span className="truncate text-ink-700">{item.name}</span>
                        <span className="flex items-center gap-1 text-ink-400">
                          <span className="tabular-nums">{formatNumber(item.count)}</span>
                          <span className="text-[8.5px] font-semibold uppercase tracking-wider text-ink-300">
                            {bcGroupLabels[item.group]}
                          </span>
                        </span>
                      </div>
                    ))}
                    {profile.bcSubcastes.length > 24 && (
                      <div className="px-2 py-1 text-[9.5px] text-ink-400 text-center">
                        +{profile.bcSubcastes.length - 24} more sub-castes
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {aggregate.scMale !== null ? (
            <div className="grid grid-cols-2 gap-2">
              <Stat
                label="SC male / female"
                value={`${formatNumber(aggregate.scMale)} / ${formatNumber(aggregate.scFemale)}`}
                sub="From village rows"
                className="col-span-2 sm:col-span-1"
              />
              <Stat
                label="ST male / female"
                value={`${formatNumber(aggregate.stMale)} / ${formatNumber(aggregate.stFemale)}`}
                sub="From village rows"
                className="col-span-2 sm:col-span-1"
              />
              {aggregate.male !== null && aggregate.female !== null ? (
                <Stat
                  label="Total male / female"
                  value={`${formatNumber(aggregate.male)} / ${formatNumber(aggregate.female)}`}
                  sub="Census 2011"
                  className="col-span-2"
                />
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              {aggregate.male !== null && aggregate.female !== null ? (
                <Stat
                  label="Total male / female"
                  value={`${formatNumber(aggregate.male)} / ${formatNumber(aggregate.female)}`}
                  sub="Census 2011"
                />
              ) : null}
              <InfoNote tone="amber">
                SC and ST male/female splits are not published in the supplied village rows. Only SC and ST totals are
                shown; no gender split is estimated.
              </InfoNote>
            </div>
          )}

          <div className="rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel>Delimitation context</SectionLabel>
              <Landmark className="h-3.5 w-3.5 text-ink-300" />
            </div>
            {isDistrict ? (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="text-ink-500">Average population per AC</span>
                  <span className="font-semibold tabular-nums text-ink-800">{formatNumber(data.district.averageAcPopulation)}</span>
                </div>
                {data.constituencies.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex min-w-0 items-center gap-1.5 text-ink-500">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[item.id] }} />
                      <span className="truncate">{item.shortName}</span>
                    </span>
                    <span
                      className={
                        Math.abs(item.deviationFromAveragePct) > 10
                          ? 'font-semibold tabular-nums text-amber-700'
                          : 'tabular-nums text-ink-500'
                      }
                    >
                      {item.deviationFromAveragePct > 0 ? '+' : ''}
                      {formatPct(item.deviationFromAveragePct, 1)}
                    </span>
                  </div>
                ))}
              </div>
            ) : isAc ? (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Deviation from region average</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {scope.ac.deviationFromAveragePct > 0 ? '+' : ''}
                    {formatPct(scope.ac.deviationFromAveragePct, 1)}
                  </p>
                </div>
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Seat equivalent</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">{scope.ac.seatEquivalent.toFixed(3)}</p>
                </div>
                <div className="col-span-2 text-[10px] leading-4 text-ink-400">
                  {formatPct(scope.ac.populationSharePct, 1)} of region population · {scope.ac.mandalCount} mandals ·{' '}
                  {scope.ac.districts.join(' + ')}
                </div>
              </div>
            ) : (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Region population share</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {formatPct(pctOf(aggregate.population, data.district.population), 2)}
                  </p>
                </div>
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">ACs represented</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {new Set(scopeAcIds).size}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-ink-100 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel>Electoral roll</SectionLabel>
              <Users className="h-3.5 w-3.5 text-ink-300" />
            </div>
            {scenarioActive || isArea || isMandalScope || scope.kind === 'selection' || isVillageSelection || isCombined ? (
              <>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">
                      {scenarioActive ? 'Scenario electors' : 'Electors'}
                    </p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">
                      {formatNumber(aggregate.electors)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Votes polled</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">
                      {formatNumber(aggregate.votesPolled)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Turnout</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">
                      {formatPct(aggregate.turnoutPct)}
                    </p>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] leading-4 text-ink-400">
                  {scenarioActive
                    ? 'Reallocated 2023 electors and votes, apportioned from the baseline AC in proportion to 2011 population. Official polling-station counts stay at AC level and are not reallocated.'
                    : '2023 ECI electors and votes apportioned to this scope in proportion to 2011 Census population. Official results remain AC-level totals.'}
                </p>
              </>
            ) : (
              <>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[9.5px] uppercase tracking-wide text-ink-400">
                      {roll ? `SSR-${roll.rollYear} electors` : 'Electors'}
                    </p>
                    <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                      {roll ? formatNumber(roll.totalElectors) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Polling stations</p>
                    <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                      {roll ? formatNumber(roll.pollingStations) : '—'}
                    </p>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] leading-4 text-ink-400">
                  {roll
                    ? 'AC-level SSR-2025 roll summary. Station names and locations are in the Booths tab where supplied (7 of 10 ACs).'
                    : 'The roll is published at AC level only. Select an AC or the PC to see its 2025 elector summary.'}
                </p>
              </>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <SectionLabel>2023 Assembly results</SectionLabel>
              <Badge tone="outline">ECI</Badge>
            </div>

            {isDistrict ? (
              <div className="mt-1.5 space-y-1.5">
                {data.constituencies.map((item) => (
                  <div key={item.id} className="rounded-lg border border-ink-100 px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-800">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[item.id] }} />
                        {item.name}
                      </span>
                      <PartyBadge party={item.election2023.winner.party} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-ink-400">
                      <span>{formatNumber(item.electors2023)} electors · {formatPct(item.turnoutPct2023)} turnout</span>
                      <span className="truncate pl-2 text-ink-500">{item.election2023.winner.candidate}</span>
                    </div>
                  </div>
                ))}
                <InfoNote className="mt-1">
                  Official ECI 2023 AC totals. Winner and runner-up vote counts are published; remaining votes are grouped
                  as Others.
                </InfoNote>
              </div>
            ) : isAc ? (
              <div className="mt-1.5 space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Electors</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatNumber(scope.ac.electors2023)}</p>
                  </div>
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Votes polled</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatNumber(scope.ac.votesPolled2023)}</p>
                  </div>
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Turnout</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatPct(scope.ac.turnoutPct2023)}</p>
                  </div>
                </div>
                <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[9px] uppercase tracking-wide text-ink-400">Winner</p>
                      <p className="text-[11px] font-semibold text-ink-800">{scope.ac.election2023.winner.candidate}</p>
                    </div>
                    <div className="text-right">
                      <PartyBadge party={scope.ac.election2023.winner.party} />
                      <p className="mt-1 text-[10px] tabular-nums text-ink-500">
                        {formatNumber(scope.ac.election2023.winner.votes)} · {formatPct(scope.ac.election2023.winner.votePct)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-1.5 border-t border-ink-100 pt-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Runner-up</p>
                    <p className="text-[10.5px] text-ink-600">
                      {scope.ac.election2023.runnerUp.candidate} · {scope.ac.election2023.runnerUp.party} ·{' '}
                      {formatNumber(scope.ac.election2023.runnerUp.votes)}
                    </p>
                  </div>
                </div>
                {scenarioActive ? (
                  <InfoNote tone="amber">
                    The recorded 2023 seat result stays with the baseline AC. Reallocation changes the live population and
                    elector totals above, not the certified result.
                  </InfoNote>
                ) : null}
                <div className="space-y-1">
                  {(['BRS', 'INC', 'BJP', 'Others'] as const).map((party) => {
                    const votes = scope.ac.election2023.parties[party]
                    const share = pctOf(votes, scope.ac.election2023.votesPolled)
                    return (
                      <div key={party} className="flex items-center gap-2 text-[10px]">
                        <span className="w-1.5 shrink-0"><span className="block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: partyColors[party] }} /></span>
                        <span className="w-9 font-medium text-ink-600">{party}</span>
                        <div className="flex-1">
                          <ProportionBar value={share} color={partyColors[party]} height="h-1" />
                        </div>
                        <span className="w-14 text-right tabular-nums text-ink-500">{formatNumber(votes)}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-2.5 py-1.5 text-[10px] leading-4 text-sky-900">
                  SSR-2025 roll: {formatNumber(scope.ac.electors2024.totalElectors)} electors across{' '}
                  {formatNumber(scope.ac.electors2024.pollingStations)} polling stations.
                </div>
              </div>
            ) : singleMandal ? (
              <div className="mt-1.5 space-y-2">
                <InfoNote tone="amber">
                  Mandal-level 2023 results are not published. The official result below is for the parent AC.
                </InfoNote>
                {ac ? (
                  <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-ink-400">Parent AC · {ac.name}</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-ink-800">{ac.election2023.winner.candidate}</span>
                      <PartyBadge party={ac.election2023.winner.party} />
                    </div>
                    <p className="mt-0.5 text-[10px] text-ink-400">
                      {formatNumber(ac.electors2023)} electors · {formatPct(ac.turnoutPct2023)} turnout
                    </p>
                    <p className="mt-1 text-[10px] text-ink-500">
                      Runner-up: {ac.election2023.runnerUp.candidate} ({ac.election2023.runnerUp.party})
                    </p>
                  </div>
                ) : null}
                {singleMandal.splitAcNames.length > 1 ? (
                  <InfoNote tone="blue">
                    {singleMandal.name} spans {singleMandal.splitAcNames.join(' and ')}. This mandal profile uses the
                    majority AC; village rows keep their own AC.
                  </InfoNote>
                ) : null}
              </div>
            ) : (
              <div className="mt-1.5 space-y-2">
                <InfoNote tone="blue">
                  {isVillageSelection
                    ? 'Village-level 2023 results are not published. The rows below are the parent AC official results.'
                    : 'Mandal-level 2023 results are not published. The rows below are the parent AC official results.'}
                </InfoNote>
                {splitMandals.length ? (
                  <InfoNote tone="amber">
                    {splitMandals.join(', ')} spans more than one AC. Village rows keep their own AC; the mandal is
                    assigned to its majority AC on the map.
                  </InfoNote>
                ) : null}
                <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-ink-400">Parent AC official totals</p>
                  <div className="mt-1 space-y-1">
                    {scopeAcIds.map((acId) => {
                      const parent = acById.get(acId)
                      if (!parent) return null
                      return (
                        <div key={acId} className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="flex min-w-0 items-center gap-1.5 text-ink-600">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: acColors[acId] }} />
                            <span className="truncate">{parent.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-ink-400">
                            {parent.election2023.winner.party} · {formatPct(parent.turnoutPct2023)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {isDistrict ? (
            <div>
              <SectionLabel>Lok Sabha results · both PCs</SectionLabel>
              <div className="mt-1 space-y-2">
                {['Adilabad (ST)', 'Peddapalle (SC)'].map((pc) => {
                  const latest = data.meta.lokSabha.find((result) => result.pc === pc && result.year === 2024)
                  const previous = data.meta.lokSabha.find((result) => result.pc === pc && result.year === 2019)
                  if (!latest) return null
                  return (
                    <div key={pc} className="rounded-lg border border-ink-100 px-2.5 py-2">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-ink-400">{pc} · 2024</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-ink-800">{latest.winner}</p>
                          <p className="text-[9.5px] text-ink-400">{formatNumber(latest.votes)} votes</p>
                        </div>
                        <PartyBadge party={latest.party} />
                      </div>
                      <p className="mt-1.5 border-t border-ink-100 pt-1.5 text-[10px] text-ink-500">
                        Runner-up: {latest.runnerUp} ({latest.runnerUpParty}) · {formatNumber(latest.margin)} margin
                      </p>
                      {previous ? (
                        <p className="mt-1 text-[9.5px] text-ink-400">
                          2019: {previous.winner} ({previous.party}) · {formatNumber(previous.margin)} margin
                        </p>
                      ) : null}
                    </div>
                  )
                })}
                <p className="text-[9.5px] leading-4 text-ink-400">
                  The region spans two Parliamentary Constituencies. Seven ACs belong to Adilabad (ST) and Chennur,
                  Bellampalle and Mancherial belong to Peddapalle (SC).
                </p>
              </div>
            </div>
          ) : null}

          {activeTowns.length > 0 ? (
            <div>
              <SectionLabel>Urban towns in scope</SectionLabel>
              <div className="mt-1 space-y-1">
                {activeTowns.map((town) => (
                  <div key={town.town} className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex items-center gap-1.5 text-ink-600">
                      <Building2 className="h-3 w-3 text-ink-300" />
                      {town.town}
                    </span>
                    <span className="tabular-nums text-ink-500">{formatNumber(town.population)}</span>
                  </div>
                ))}
                <p className="text-[9.5px] leading-4 text-ink-400">
                  Census town rows are reference records only; their population is already included in the village and
                  mandal totals and is not added again.
                </p>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-dashed border-ink-200 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <Layers3 className="h-3.5 w-3.5 text-ink-300" />
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-400">Natural coverage</p>
            </div>
            <p className="mt-1 text-[10px] leading-4 text-ink-400">
              Forest and river vector geometry was not supplied, so spatial overlap is unavailable. Nothing has been estimated
              or drawn.
            </p>
          </div>

          <div className="space-y-2 border-t border-ink-100 pt-3">
            {scope.kind === 'selection' || scope.kind === 'villageSelection' ? (
              <button
                type="button"
                onClick={onExportSelection}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-[11px] font-semibold text-ink-700 transition-colors hover:bg-ink-50"
              >
                <Download className="h-3.5 w-3.5" />
                {isVillageSelection ? 'Export selected villages' : 'Export selected mandals'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAudit}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-[11px] font-semibold text-ink-700 transition-colors hover:bg-ink-50"
              >
                <MapPin className="h-3.5 w-3.5" />
                Open reconciliation log
              </button>
            )}
            <p className="text-center text-[9.5px] leading-4 text-ink-400">
              2011 Census baseline for 2026 delimitation analysis. No 2026 projections; supplemented and unavailable
              values are labelled.
            </p>
          </div>
        </div>
      </div>
    </aside>
  )
}
