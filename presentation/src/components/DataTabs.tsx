import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { CheckCircle2, Database, FileSearch, Map as MapIcon, Vote, XCircle } from 'lucide-react'
import type { DataTabKey, Village } from '../types'
import { acColors, data, issues, partyColors } from '../lib/data'
import { cx, fmt, pct, signed } from '../lib/format'
import { Badge, Card, StackBar } from './ui'

interface Props {
  tab: DataTabKey
  onTab: (t: DataTabKey) => void
  scopeVillages: Village[]
  scopeLabel: string
  wsIds: Set<string>
}

const th = 'px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-ink-400'
const td = 'px-3 py-1.5 tabular-nums'

function Crosswalk({ scopeVillages, scopeLabel, wsIds }: Omit<Props, 'tab' | 'onTab'>) {
  const [level, setLevel] = useState<'mandal' | 'village'>('mandal')
  const [q, setQ] = useState('')
  const mandalIds = new Set(scopeVillages.map((v) => v.mandalId))
  const mandals = data.mandals.filter((m) => mandalIds.has(m.id))
  const vs = scopeVillages.filter((v) => !q || v.name.toLowerCase().includes(q.toLowerCase()) || v.censusCode.includes(q))
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <div className="flex rounded-lg bg-ink-100 p-0.5 text-[11.5px] font-semibold">
          {(['mandal', 'village'] as const).map((l) => (
            <button key={l} onClick={() => setLevel(l)} className={cx('rounded-md px-2.5 py-1', level === l ? 'bg-white shadow-sm' : 'text-ink-500')}>{l === 'mandal' ? `Mandals (${mandals.length})` : `Villages (${fmt(scopeVillages.length)})`}</button>
          ))}
        </div>
        <span className="text-[11.5px] text-ink-500">Scope: {scopeLabel}</span>
        {level === 'village' ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name or Census code" className="ml-auto w-56 rounded-lg border border-ink-200 px-2.5 py-1 text-[12px]" /> : null}
      </div>
      <div className="max-h-[420px] overflow-auto">
        {level === 'mandal' ? (
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-white shadow-[0_1px_0_#edf0f5]"><tr>
              <th className={th}>Current mandal</th><th className={th}>2011 tahsil(s)</th><th className={th}>District</th><th className={th}>AC (2008 order)</th>
              <th className={cx(th, 'text-right')}>Villages</th><th className={cx(th, 'text-right')}>Population</th><th className={cx(th, 'text-right')}>SC %</th><th className={cx(th, 'text-right')}>ST %</th><th className={cx(th, 'text-right')}>Muslim %</th><th className={cx(th, 'text-right')}>Urban %</th>
            </tr></thead>
            <tbody>
              {mandals.map((m) => (
                <tr key={m.id} className="border-t border-ink-100 hover:bg-ink-50">
                  <td className={cx(td, 'font-semibold text-ink-900')}>{m.name}{m.split ? <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-500" title="Split across ACs" /> : null}</td>
                  <td className={cx(td, 'text-ink-600')}>{m.oldMandals.join(', ')}</td>
                  <td className={cx(td, 'text-ink-600')}>{m.district}</td>
                  <td className={td}>{m.acIds.map((a) => (
                    <span key={a} className="mr-1.5 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: acColors[a] }} />{data.constituencies.find((c) => c.id === a)?.name}{m.split ? <span className="text-ink-400"> ({fmt(m.acPopulation[a])})</span> : null}</span>
                  ))}</td>
                  <td className={cx(td, 'text-right')}>{m.villageCount}</td>
                  <td className={cx(td, 'text-right font-semibold')}>{fmt(m.population)}</td>
                  <td className={cx(td, 'text-right')}>{pct(m.scPct)}</td>
                  <td className={cx(td, 'text-right')}>{pct(m.stPct)}</td>
                  <td className={cx(td, 'text-right', m.muslimPct === null && 'text-ink-300')}>{m.muslimPct === null ? 'n/a' : pct(m.muslimPct)}</td>
                  <td className={cx(td, 'text-right')}>{pct(m.urbanPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-white shadow-[0_1px_0_#edf0f5]"><tr>
              <th className={th}>Census code</th><th className={th}>Village / town</th><th className={th}>Mandal</th><th className={th}>2011 tahsil</th><th className={th}>AC</th><th className={th}>Type</th>
              <th className={cx(th, 'text-right')}>Population</th><th className={cx(th, 'text-right')}>SC</th><th className={cx(th, 'text-right')}>ST</th><th className={th}>Map</th>
            </tr></thead>
            <tbody>
              {vs.slice(0, 600).map((v) => (
                <tr key={v.id} className={cx('border-t border-ink-100 hover:bg-ink-50', wsIds.has(v.id) && 'bg-gold-500/[0.08]')}>
                  <td className={cx(td, 'font-mono text-[11px] text-ink-500')}>{v.id}</td>
                  <td className={cx(td, 'font-semibold text-ink-900')}>{v.name}</td>
                  <td className={td}>{v.mandalName}</td>
                  <td className={cx(td, 'text-ink-500')}>{v.oldMandal}</td>
                  <td className={td}>{v.acName}</td>
                  <td className={td}>{v.areaType}</td>
                  <td className={cx(td, 'text-right font-semibold')}>{fmt(v.population)}</td>
                  <td className={cx(td, 'text-right')}>{fmt(v.sc)}</td>
                  <td className={cx(td, 'text-right')}>{fmt(v.st)}</td>
                  <td className={td}>{v.geometryStatus === 'matched' ? <Badge tone="green">polygon</Badge> : v.geometryStatus === 'alias' ? <Badge tone="blue">town polygon</Badge> : <Badge tone="amber">no polygon</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {level === 'village' && vs.length > 600 ? <p className="px-4 py-2 text-[11px] text-ink-400">First 600 of {fmt(vs.length)} rows shown. Use the filter or Export CSV for all rows.</p> : null}
      </div>
    </div>
  )
}

function Booths() {
  const cs = data.constituencies
  return (
    <div className="space-y-4 px-4 pb-4">
      <p className="text-[12px] text-ink-500">Booth-level polling-station lists were not supplied, so electors are shown per AC from the CEO Telangana SSR-2025 final roll (published 06.01.2025), alongside the ECI 2023 Form-21 results.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead className="shadow-[0_1px_0_#edf0f5]"><tr>
            <th className={th}>AC</th><th className={th}>PC</th><th className={cx(th, 'text-right')}>Population 2011</th><th className={cx(th, 'text-right')}>Deviation</th><th className={cx(th, 'text-right')}>Polling stations</th><th className={cx(th, 'text-right')}>Electors 2025</th><th className={cx(th, 'text-right')}>F per 1,000 M</th><th className={cx(th, 'text-right')}>Electors 2023</th><th className={cx(th, 'text-right')}>Turnout</th><th className={th}>2023 winner</th><th className={cx(th, 'w-48')}>Vote share</th>
          </tr></thead>
          <tbody>
            {cs.map((c) => (
              <tr key={c.id} className="border-t border-ink-100">
                <td className={cx(td, 'font-semibold')}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: acColors[c.id] }} />{c.no}. {c.name}</td>
                <td className={cx(td, 'text-ink-500')}>{c.parliamentConstituency}</td>
                <td className={cx(td, 'text-right')}>{fmt(c.population)}</td>
                <td className={cx(td, 'text-right', Math.abs(c.deviationPct) > 10 ? 'text-rose-600' : '')}>{signed(c.deviationPct)}</td>
                <td className={cx(td, 'text-right')}>{fmt(c.ssr2025.pollingStations)}</td>
                <td className={cx(td, 'text-right font-semibold')}>{fmt(c.ssr2025.total)}</td>
                <td className={cx(td, 'text-right')}>{Math.round((c.ssr2025.female / c.ssr2025.male) * 1000)}</td>
                <td className={cx(td, 'text-right')}>{fmt(c.election2023.electors)}</td>
                <td className={cx(td, 'text-right')}>{pct(c.election2023.turnoutPct, 2)}</td>
                <td className={td}><span className="font-semibold" style={{ color: partyColors[c.election2023.winner.party] }}>{c.election2023.winner.party}</span> · {c.election2023.winner.candidate}</td>
                <td className={td}><StackBar height="h-2" parts={(['BRS', 'INC', 'BJP', 'Others'] as const).map((k) => ({ label: k, value: c.election2023.parties[k], color: partyColors[k] }))} /></td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink-200 font-bold">
              <td className={td}>Region</td><td className={td}></td><td className={cx(td, 'text-right')}>{fmt(data.region.population)}</td><td className={td}></td>
              <td className={cx(td, 'text-right')}>{fmt(data.region.pollingStations)}</td><td className={cx(td, 'text-right')}>{fmt(data.region.ssr2025)}</td><td className={td}></td>
              <td className={cx(td, 'text-right')}>{fmt(data.region.electors2023)}</td><td className={cx(td, 'text-right')}>{pct((data.region.votesPolled2023 / data.region.electors2023) * 100, 2)}</td><td className={td}></td><td className={td}></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Lok Sabha results</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {data.meta.lokSabha.map((l) => (
            <div key={`${l.pc}-${l.year}`} className="rounded-xl border border-ink-100 bg-ink-50/60 p-3">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-400">{l.pc} · {l.year}</p>
              <p className="font-display text-[14px] font-bold text-ink-900">{l.winner} <span style={{ color: partyColors[l.party] ?? '#64748b' }}>({l.party})</span></p>
              <p className="text-[11.5px] text-ink-500">{fmt(l.votes)} votes · margin {fmt(l.margin)} over {l.runnerUp} ({l.runnerUpParty})</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function integrityChecks() {
  const r = data.region
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const ids = new Set(data.villages.map((v) => v.id))
  return [
    { label: 'Every village has a unique Census Village_ID', ok: ids.size === data.villages.length, detail: `${fmt(ids.size)} unique of ${fmt(data.villages.length)} rows` },
    { label: 'Villages sum to the official 2011 total (2,741,239)', ok: sum(data.villages.map((v) => v.population)) === 2741239, detail: fmt(sum(data.villages.map((v) => v.population))) },
    { label: 'Mandals sum to the region', ok: sum(data.mandals.map((m) => m.population)) === r.population, detail: `${data.mandals.length} mandals` },
    { label: 'ACs sum to the region', ok: sum(data.constituencies.map((c) => c.population)) === r.population, detail: '10 ACs, whole 2011 tahsils (Delimitation Order 2008)' },
    { label: 'Districts match official 2011 district totals', ok: sum(data.districts.map((d) => d.population)) === r.population, detail: data.districts.map((d) => `${d.name} ${fmt(d.population)}`).join(' · ') },
    { label: 'Male + female = population in every village', ok: data.villages.every((v) => v.male + v.female === v.population), detail: 'Census 2011 PCA' },
    { label: 'ECI candidate votes sum to votes polled in every AC', ok: data.constituencies.every((c) => sum(c.election2023.candidates.map((x) => x.votes)) === c.election2023.votesPolled), detail: 'Form-21, incl. NOTA and postal' },
    { label: 'SSR-2025 male + female + TG + service = total in every AC', ok: data.constituencies.every((c) => c.ssr2025.male + c.ssr2025.female + c.ssr2025.thirdGender + c.ssr2025.service === c.ssr2025.total), detail: 'CEO Telangana' },
    { label: '22 urban towns total 760,259', ok: data.towns.length === 22 && sum(data.towns.map((t) => t.population)) === 760259, detail: `${data.towns.length} towns, ${fmt(sum(data.towns.map((t) => t.population)))}` },
  ]
}

function Audit() {
  const [cat, setCat] = useState('all')
  const cats = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of issues) m.set(i.category, (m.get(i.category) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [])
  const checks = integrityChecks()
  const list = issues.filter((i) => cat === 'all' || i.category === cat)
  return (
    <div className="grid gap-4 px-4 pb-4 xl:grid-cols-[380px_1fr]">
      <div className="space-y-3">
        <div className="rounded-xl border border-ink-100 p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Live integrity checks</p>
          {checks.map((c) => (
            <div key={c.label} className="flex gap-2 py-1 text-[12px]">
              {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
              <div><p className="font-semibold text-ink-800">{c.label}</p><p className="text-[11px] text-ink-400">{c.detail}</p></div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-ink-100 p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Sources</p>
          {data.meta.sources.map((s) => (
            <div key={s.name} className="py-1 text-[11.5px]"><p className="font-semibold text-ink-800">{s.name}</p><p className="text-ink-500">{s.file} — {s.use}</p></div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button onClick={() => setCat('all')} className={cx('rounded-lg px-2.5 py-1 text-[11.5px] font-semibold', cat === 'all' ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-600')}>All corrections ({issues.length})</button>
          {cats.map(([c, n]) => (
            <button key={c} onClick={() => setCat(c)} className={cx('rounded-lg px-2.5 py-1 text-[11.5px] font-semibold', cat === c ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-600')}>{c} ({n})</button>
          ))}
        </div>
        <div className="max-h-[420px] overflow-auto rounded-xl border border-ink-100">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-white shadow-[0_1px_0_#edf0f5]"><tr><th className={th}>Severity</th><th className={th}>Where</th><th className={th}>Was</th><th className={th}>Now</th><th className={th}>Evidence</th></tr></thead>
            <tbody>
              {list.map((i, n) => (
                <tr key={n} className="border-t border-ink-100 align-top">
                  <td className="px-3 py-1.5"><Badge tone={i.severity === 'high' ? 'red' : i.severity === 'medium' ? 'amber' : 'slate'}>{i.severity}</Badge></td>
                  <td className="px-3 py-1.5 font-semibold text-ink-800">{i.where}<p className="text-[10.5px] font-normal text-ink-400">{i.category}</p></td>
                  <td className="px-3 py-1.5 text-rose-700">{i.found}</td>
                  <td className="px-3 py-1.5 text-emerald-700">{i.fixed}</td>
                  <td className="px-3 py-1.5 text-[11.5px] text-ink-500">{i.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export function DataTabs(p: Props) {
  const tabs: Array<{ key: DataTabKey; label: string; icon: ReactNode }> = [
    { key: 'crosswalk', label: 'Crosswalk', icon: <MapIcon className="h-4 w-4" /> },
    { key: 'booths', label: 'Booths & results', icon: <Vote className="h-4 w-4" /> },
    { key: 'audit', label: 'Audit log', icon: <FileSearch className="h-4 w-4" /> },
  ]
  return (
    <Card className="overflow-hidden" >
      <div id="data-tabs" className="flex items-center gap-1 border-b border-ink-100 px-3 pt-3">
        <Database className="mx-1 h-4 w-4 text-ink-300" />
        {tabs.map((t) => (
          <button key={t.key} onClick={() => p.onTab(t.key)} className={cx('-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12.5px] font-semibold transition', p.tab === t.key ? 'border-gold-500 text-ink-950' : 'border-transparent text-ink-500 hover:text-ink-800')}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>
      <div className="pt-3">
        {p.tab === 'crosswalk' ? <Crosswalk scopeVillages={p.scopeVillages} scopeLabel={p.scopeLabel} wsIds={p.wsIds} /> : p.tab === 'booths' ? <Booths /> : <Audit />}
      </div>
    </Card>
  )
}
