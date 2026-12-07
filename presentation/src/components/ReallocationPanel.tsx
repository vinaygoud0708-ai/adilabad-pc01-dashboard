import { useMemo, useState } from 'react'
import { ArrowRight, Download, FlaskConical, X } from 'lucide-react'
import type { Village } from '../types'
import { acColors, data, villageById } from '../lib/data'
import { downloadCsv } from '../lib/csv'
import { fmt, signed, todayStamp } from '../lib/format'
import { Badge, Note } from './ui'

const AVG = data.region.population / data.constituencies.length

export function ReallocationPanel({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const vs = useMemo(() => ids.map((id) => villageById.get(id)!).filter(Boolean), [ids])
  const fromAc = vs.reduce<Record<string, number>>((m, v) => ((m[v.acId] = (m[v.acId] ?? 0) + v.population), m), {})
  const defaultTarget = data.constituencies.find((c) => !fromAc[c.id])?.id ?? data.constituencies[0].id
  const [target, setTarget] = useState(defaultTarget)
  const targetMandals = data.mandals.filter((m) => m.acIds.includes(target))
  const [mandal, setMandal] = useState(targetMandals[0]?.id ?? '')
  const mandalId = targetMandals.some((m) => m.id === mandal) ? mandal : targetMandals[0]?.id ?? ''
  const moved = vs.filter((v) => v.acId !== target)
  const movedPop = moved.reduce((s, v) => s + v.population, 0)

  const rows = data.constituencies.map((c) => {
    const out = moved.filter((v) => v.acId === c.id).reduce((s, v) => s + v.population, 0)
    const after = c.population - out + (c.id === target ? movedPop : 0)
    return { c, before: c.population, after, devBefore: ((c.population - AVG) / AVG) * 100, devAfter: ((after - AVG) / AVG) * 100 }
  })
  const maxPop = Math.max(...rows.map((r) => Math.max(r.before, r.after)))
  const exportRows = () =>
    downloadCsv<Village>(`reallocation-scenario-${todayStamp()}.csv`, vs, [
      { label: 'Census code', value: (v) => v.censusCode },
      { label: 'Village', value: (v) => v.name },
      { label: 'From mandal', value: (v) => v.mandalName },
      { label: 'From AC', value: (v) => v.acName },
      { label: 'To mandal (scenario)', value: () => data.mandals.find((m) => m.id === mandalId)?.name ?? '' },
      { label: 'To AC (scenario)', value: () => data.constituencies.find((c) => c.id === target)?.name ?? '' },
      { label: 'Population 2011', value: (v) => v.population },
      { label: 'SC', value: (v) => v.sc },
      { label: 'ST', value: (v) => v.st },
      { label: 'Scenario', value: () => 'What-if only. Source data unchanged.' },
    ])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-gold-500"><FlaskConical className="h-3.5 w-3.5" /> What-if scenario</p>
            <h3 className="font-display text-[20px] font-extrabold text-ink-950">Reallocation sandbox</h3>
            <p className="text-[12px] text-ink-500">Move all {fmt(vs.length)} workspace villages ({fmt(vs.reduce((s, v) => s + v.population, 0))} people) to another AC and mandal.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <Note tone="amber">This is a scenario. It never changes the source data, and official ECI / SSR figures stay whole-AC.</Note>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Target AC
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 w-full rounded-xl border border-ink-200 px-3 py-2 text-[13px] font-semibold normal-case tracking-normal text-ink-800">
              {data.constituencies.map((c) => <option key={c.id} value={c.id}>{c.no}. {c.name}</option>)}
            </select>
          </label>
          <label className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Target mandal
            <select value={mandalId} onChange={(e) => setMandal(e.target.value)} className="mt-1 w-full rounded-xl border border-ink-200 px-3 py-2 text-[13px] font-semibold normal-case tracking-normal text-ink-800">
              {targetMandals.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-ink-600">
          {Object.entries(fromAc).map(([a, n]) => <Badge key={a} tone="outline"><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[a] }} />{data.constituencies.find((c) => c.id === a)?.name}: {fmt(n)}</Badge>)}
          <ArrowRight className="h-4 w-4" />
          <Badge tone="gold">{data.constituencies.find((c) => c.id === target)?.name}: +{fmt(movedPop)}</Badge>
        </div>
        <table className="mt-4 w-full text-[12px]">
          <thead className="text-left text-[10px] uppercase tracking-wider text-ink-400">
            <tr><th className="py-1.5">AC</th><th className="text-right">Before</th><th className="text-right">After</th><th className="w-[30%] px-3"></th><th className="text-right">Deviation before → after</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c.id} className={r.before !== r.after ? 'border-t border-ink-100 bg-gold-500/[0.06] font-semibold' : 'border-t border-ink-100'}>
                <td className="py-1.5"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: acColors[r.c.id] }} />{r.c.name}</td>
                <td className="text-right tabular-nums">{fmt(r.before)}</td>
                <td className="text-right tabular-nums">{fmt(r.after)}</td>
                <td className="px-3">
                  <div className="relative h-2 rounded-full bg-ink-100">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-ink-300" style={{ width: `${(r.before / maxPop) * 100}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500" style={{ width: `${(r.after / maxPop) * 100}%`, backgroundColor: acColors[r.c.id], opacity: 0.85 }} />
                  </div>
                </td>
                <td className="text-right tabular-nums">{signed(r.devBefore)} → <span className={Math.abs(r.devAfter) > 10 ? 'text-rose-600' : 'text-emerald-700'}>{signed(r.devAfter)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[10.5px] text-ink-400">Average AC = {fmt(AVG)} (region ÷ 10). Deviation beyond ±10% is shown in red.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={exportRows} className="flex items-center gap-2 rounded-xl bg-ink-900 px-3 py-2 text-[12.5px] font-bold text-white hover:bg-ink-800"><Download className="h-4 w-4" /> Export scenario rows</button>
        </div>
      </div>
    </div>
  )
}
