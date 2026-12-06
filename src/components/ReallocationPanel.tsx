import { useMemo, useState } from 'react'
import { ArrowRight, Download, Info, MoveRight, RotateCcw, Sparkles } from 'lucide-react'
import type { Village } from '../types'
import { acById, acColors, acShortName, data } from '../lib/data'
import type { AllocationMap } from '../lib/electorate'
import type { ScenarioModel, ScenarioTotals } from '../lib/scenario'
import { formatNumber, formatPct, pctOf } from '../lib/format'
import { Badge, InfoNote, ProportionBar } from './ui'

interface ReallocationPanelProps {
  selectedVillages: Village[]
  allocations: AllocationMap
  scenario: ScenarioModel
  onApply: (acId: string, mandalId: string) => void
  onReset: () => void
  onClearSelection: () => void
  onExport: () => void
  onFocusAc: (id: string) => void
}

function sumBy(villages: Village[], pick: (village: Village) => number): number {
  return villages.reduce((total, village) => total + pick(village), 0)
}

function Delta({ value }: { value: number }) {
  const tone = value > 0 ? 'text-emerald-700' : value < 0 ? 'text-rose-700' : 'text-ink-400'
  return (
    <span className={`tabular-nums ${tone}`}>
      {value > 0 ? '+' : ''}
      {formatNumber(value)}
    </span>
  )
}

function AcScenarioRow({ acId, after }: { acId: string; after: ScenarioTotals }) {
  const ac = acById.get(acId)
  if (!ac) return null
  const delta = after.population - ac.population
  return (
    <div className="rounded-lg border border-ink-100 bg-white px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold text-ink-800">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: acColors[ac.id] }} />
          <span className="truncate">{ac.name}</span>
        </span>
        <span className="shrink-0 text-[9.5px] font-semibold">
          <Delta value={delta} />
        </span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9.5px] text-ink-400">
        <span>
          Population <span className="font-semibold tabular-nums text-ink-700">{formatNumber(after.population)}</span>
        </span>
        <span>
          Electors <span className="font-semibold tabular-nums text-ink-700">{formatNumber(Math.round(after.electors))}</span>
        </span>
        <span>
          SC <span className="font-semibold tabular-nums text-ink-700">{formatPct(pctOf(after.sc, after.population))}</span>
        </span>
        <span>
          ST <span className="font-semibold tabular-nums text-ink-700">{formatPct(pctOf(after.st, after.population))}</span>
        </span>
      </div>
      <div className="mt-1">
        <ProportionBar
          value={pctOf(after.population, data.district.population)}
          color={acColors[ac.id]}
          height="h-1"
        />
      </div>
    </div>
  )
}

export function ReallocationPanel({
  selectedVillages,
  allocations,
  scenario,
  onApply,
  onReset,
  onClearSelection,
  onExport,
  onFocusAc,
}: ReallocationPanelProps) {
  const [targetAc, setTargetAc] = useState('')
  const [targetMandal, setTargetMandal] = useState('')

  const targetMandals = useMemo(
    () =>
      targetAc
        ? data.mandals.filter((mandal) => mandal.acId === targetAc || mandal.acIds.includes(targetAc))
        : [],
    [targetAc],
  )

  const selectedPopulation = sumBy(selectedVillages, (village) => village.population)
  const selectedSc = sumBy(selectedVillages, (village) => village.sc)
  const selectedSt = sumBy(selectedVillages, (village) => village.st)
  const sourceAcIds = Array.from(new Set(selectedVillages.map((village) => village.acId)))
  const movedVillages = data.villages.filter((village) => allocations[village.id])
  const canApply = Boolean(targetAc && targetMandal && selectedVillages.length)
  const targetAcObject = targetAc ? acById.get(targetAc) : null
  const targetMandalObject = targetMandal ? data.mandals.find((mandal) => mandal.id === targetMandal) : null

  const affected = scenario.affectedAcIds
    .map((id) => {
      const ac = acById.get(id)
      const after = scenario.acTotals.get(id)
      return ac && after ? { acId: id, after } : null
    })
    .filter((item): item is { acId: string; after: ScenarioTotals } => Boolean(item))

  return (
    <div className="overflow-hidden rounded-xl border border-ink-200/80 shadow-card">
      <div className="bg-ink-900 px-3 py-2.5 text-white">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white/50">
              <Sparkles className="h-3 w-3" />
              Reallocation sandbox
            </p>
            <p className="mt-0.5 font-display text-[15px] font-extrabold leading-5 tracking-tight">
              {selectedVillages.length
                ? `${selectedVillages.length} village${selectedVillages.length === 1 ? '' : 's'} selected`
                : 'Move villages live'}
            </p>
            <p className="mt-0.5 text-[9.5px] text-white/60">
              {selectedVillages.length
                ? `${formatNumber(selectedPopulation)} people · ${sourceAcIds.map((id) => acShortName(id)).join(' + ')}`
                : 'Select villages on the map or in the village list to begin.'}
            </p>
          </div>
          <Badge tone="gold" className="shrink-0">
            Live what-if
          </Badge>
        </div>
      </div>

      <div className="space-y-2.5 px-3 py-2.5">
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-ink-50 px-1.5 py-1.5">
            <p className="text-[8.5px] uppercase tracking-wide text-ink-400">Population</p>
            <p className="text-[11px] font-semibold tabular-nums text-ink-800">{formatNumber(selectedPopulation)}</p>
          </div>
          <div className="rounded-lg bg-ink-50 px-1.5 py-1.5">
            <p className="text-[8.5px] uppercase tracking-wide text-ink-400">SC</p>
            <p className="text-[11px] font-semibold tabular-nums text-ink-800">{formatPct(pctOf(selectedSc, selectedPopulation))}</p>
          </div>
          <div className="rounded-lg bg-ink-50 px-1.5 py-1.5">
            <p className="text-[8.5px] uppercase tracking-wide text-ink-400">ST</p>
            <p className="text-[11px] font-semibold tabular-nums text-ink-800">{formatPct(pctOf(selectedSt, selectedPopulation))}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block">
            <span className="mb-1 block text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Move selected villages to
            </span>
            <select
              value={targetAc}
              onChange={(event) => {
                setTargetAc(event.target.value)
                setTargetMandal('')
              }}
              className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-2.5 pr-7 text-[11.5px] font-medium text-ink-800 outline-none focus:border-ink-500"
              aria-label="Target Assembly Constituency"
            >
              <option value="">Target Assembly segment…</option>
              {data.constituencies.map((ac) => (
                <option key={ac.id} value={ac.id}>
                  {ac.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Target mandal
            </span>
            <select
              value={targetMandal}
              onChange={(event) => setTargetMandal(event.target.value)}
              disabled={!targetAc}
              className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-2.5 pr-7 text-[11.5px] font-medium text-ink-800 outline-none focus:border-ink-500 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-300"
              aria-label="Target mandal"
            >
              <option value="">{targetAc ? 'Target mandal…' : 'Choose an AC first'}</option>
              {targetMandals.map((mandal) => (
                <option key={mandal.id} value={mandal.id}>
                  {mandal.name} · {mandal.district}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          disabled={!canApply}
          onClick={() => {
            if (!canApply) return
            onApply(targetAc, targetMandal)
            setTargetMandal('')
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <MoveRight className="h-3.5 w-3.5" />
          {targetAcObject && targetMandalObject
            ? `Move to ${targetMandalObject.name} · ${acShortName(targetAcObject.id)}`
            : 'Apply reallocation'}
        </button>

        {scenario.movedVillageCount > 0 ? (
          <div className="rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#7c5a12]">
                <ArrowRight className="h-3 w-3" />
                Scenario active
              </span>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 rounded-md border border-gold-500/40 bg-white px-1.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#7c5a12] hover:bg-gold-500/15"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset
              </button>
            </div>
            <p className="mt-1 text-[10px] leading-4 text-ink-600">
              {scenario.movedVillageCount} village{scenario.movedVillageCount === 1 ? '' : 's'} ·{' '}
              {formatNumber(scenario.movedPopulation)} people moved across {affected.length} AC
              {affected.length === 1 ? '' : 's'}. Boundary geometry stays fixed; only the live summary is recalculated.
            </p>
            <div className="mt-1.5 space-y-1.5">
              {affected.map((item) => (
                <AcScenarioRow key={item.acId} acId={item.acId} after={item.after} />
              ))}
            </div>
            <button
              type="button"
              onClick={onExport}
              className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-ink-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-ink-600 hover:bg-ink-50"
            >
              <Download className="h-3 w-3" />
              Export {movedVillages.length} moved village{movedVillages.length === 1 ? '' : 's'}
            </button>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {movedVillages.slice(0, 8).map((village) => {
                const allocation = allocations[village.id]
                const target = acById.get(allocation.acId)
                return (
                  <button
                    key={village.id}
                    type="button"
                    onClick={() => allocation && target && onFocusAc(target.id)}
                    className="inline-flex max-w-full items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1 py-0.5 text-[9px] font-medium text-rose-700 hover:bg-rose-100"
                    title={`${village.name} → ${target?.name ?? allocation.acId}`}
                  >
                    <span className="truncate">{village.name}</span>
                    <span className="text-rose-400">→</span>
                    <span className="shrink-0">{acShortName(allocation.acId)}</span>
                  </button>
                )
              })}
              {movedVillages.length > 8 ? (
                <span className="px-1 py-0.5 text-[9px] text-ink-400">+{movedVillages.length - 8} more</span>
              ) : null}
            </div>
          </div>
        ) : null}

        {!scenario.movedVillageCount ? (
          <InfoNote tone="blue">
            Pick a target Assembly segment and mandal, then apply. Population, SC/ST shares, electors and turnout in the
            inspector and KPI strip recalculate instantly. Nothing is written back to the source data.
          </InfoNote>
        ) : null}

        {selectedVillages.length ? (
          <div className="flex items-center justify-between gap-2 text-[9.5px] text-ink-400">
            <span>Baseline source: {sourceAcIds.map((id) => acShortName(id)).join(' + ')}</span>
            <button
              type="button"
              onClick={onClearSelection}
              className="font-semibold text-ink-500 underline decoration-ink-300 underline-offset-2 hover:text-ink-800"
            >
              Clear selection
            </button>
          </div>
        ) : (
          <p className="flex items-start gap-1 text-[9px] leading-3.5 text-ink-400">
            <Info className="mt-0.5 h-2.5 w-2.5 shrink-0" />
            Reallocation is illustrative. Census totals and official ECI 2023 results are never rewritten; elector and
            vote figures are allocated in proportion to 2011 population.
          </p>
        )}

        <p className="text-center text-[8.5px] leading-3.5 text-ink-300">
          Scenario totals are not an official delimitation order.
        </p>
      </div>
    </div>
  )
}
