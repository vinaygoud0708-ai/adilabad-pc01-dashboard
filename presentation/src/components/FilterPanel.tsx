import { useMemo, useState } from 'react'
import { Check, Download, Eraser, Layers, Minus, Plus, Search } from 'lucide-react'
import type { LayerKey, LayerVisibility, MixedTab, SelectionMode, Village, Workspace } from '../types'
import { acColors, data, mandalById } from '../lib/data'
import { cx, fmt } from '../lib/format'
import { Badge, Card, SectionLabel, Segmented } from './ui'

const LIMIT = 300

interface Props {
  district: string
  acId: string
  mandalId: string
  onDistrict: (v: string) => void
  onAc: (v: string) => void
  onMandal: (v: string) => void
  mode: SelectionMode
  onMode: (m: SelectionMode) => void
  mixedTab: MixedTab
  onMixedTab: (t: MixedTab) => void
  ws: Workspace
  wsIds: Set<string>
  onToggleMandal: (id: string) => void
  onToggleVillage: (id: string) => void
  onSelectMandals: (ids: string[]) => void
  onClear: () => void
  layers: LayerVisibility
  onLayer: (k: LayerKey, v: boolean) => void
  exportLabel: string
  onExport: () => void
}

const layerLabels: Array<{ key: LayerKey; label: string }> = [
  { key: 'mandals', label: 'Mandal boundaries' },
  { key: 'villages', label: 'Village boundaries' },
  { key: 'acBorders', label: 'AC borders' },
  { key: 'districtBoundary', label: 'District boundary' },
  { key: 'labels', label: 'Labels' },
]

const selectCls = 'w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-[12.5px] font-medium text-ink-800 shadow-sm focus:border-ink-400 focus:outline-none'

export function FilterPanel(p: Props) {
  const [query, setQuery] = useState('')
  const acs = data.constituencies.filter((c) => p.district === 'all' || c.districts.includes(p.district))
  const mandalOptions = data.mandals.filter(
    (m) => (p.district === 'all' || m.district === p.district) && (p.acId === 'all' || m.acIds.includes(p.acId)),
  )
  const showMandalList = p.mode === 'mandal' || (p.mode === 'mixed' && p.mixedTab === 'mandals')
  const selectedM = new Set(p.ws.mandals)
  const excluded = new Set(p.ws.excluded)
  const extra = new Set(p.ws.extra)
  const q = query.trim().toLowerCase()

  const mandalList = useMemo(
    () => mandalOptions.filter((m) => !q || m.name.toLowerCase().includes(q) || m.acName.toLowerCase().includes(q)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.district, p.acId, q],
  )
  const villageList = useMemo(() => {
    const out: Village[] = []
    for (const v of data.villages) {
      if (p.district !== 'all' && v.district !== p.district) continue
      if (p.acId !== 'all' && v.acId !== p.acId) continue
      if (p.mandalId !== 'all' && v.mandalId !== p.mandalId) continue
      if (q && !v.name.toLowerCase().includes(q) && !v.mandalName.toLowerCase().includes(q) && !v.censusCode.includes(q)) continue
      out.push(v)
    }
    return out.sort((a, b) => a.mandalName.localeCompare(b.mandalName) || a.name.localeCompare(b.name))
  }, [p.district, p.acId, p.mandalId, q])

  const wsMandalVillages = p.ws.mandals.reduce((s, id) => s + (mandalById.get(id)?.villageCount ?? 0), 0)

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div>
        <SectionLabel>Scope &amp; filters</SectionLabel>
        <div className="mt-2 space-y-2">
          <select className={selectCls} value={p.district} onChange={(e) => p.onDistrict(e.target.value)} aria-label="District">
            <option value="all">All 4 districts</option>
            {data.districts.map((d) => (
              <option key={d.name} value={d.name}>{d.name}</option>
            ))}
          </select>
          <select className={selectCls} value={p.acId} onChange={(e) => p.onAc(e.target.value)} aria-label="Assembly segment">
            <option value="all">All assembly segments ({acs.length})</option>
            {acs.map((c) => (
              <option key={c.id} value={c.id}>{c.no}. {c.name}</option>
            ))}
          </select>
          <select className={selectCls} value={p.mandalId} onChange={(e) => p.onMandal(e.target.value)} aria-label="Mandal">
            <option value="all">All mandals ({mandalOptions.length})</option>
            {mandalOptions.map((m) => (
              <option key={m.id} value={m.id}>{m.name}{m.split ? ' • split' : ''}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <SectionLabel>Selection granularity</SectionLabel>
        <div className="mt-2">
          <Segmented
            value={p.mode}
            onChange={p.onMode}
            options={[
              { value: 'mandal', label: 'Mandal', title: 'Pick whole mandals only' },
              { value: 'village', label: 'Village', title: 'Pick individual villages only' },
              { value: 'mixed', label: 'Mixed', title: 'Whole mandals plus extra villages' },
            ]}
          />
        </div>
        {p.mode === 'mixed' ? (
          <div className="mt-2">
            <Segmented
              size="sm"
              value={p.mixedTab}
              onChange={p.onMixedTab}
              options={[
                { value: 'mandals', label: `Pick whole mandals (${p.ws.mandals.length})` },
                { value: 'villages', label: `Add villages (${p.ws.extra.length})` },
              ]}
            />
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-gold-500/30 bg-gold-500/[0.06] p-3">
        <div className="flex items-center justify-between">
          <SectionLabel className="text-[#8a6415]">Workspace</SectionLabel>
          <button onClick={p.onClear} disabled={!p.wsIds.size && !p.ws.mandals.length} className="flex items-center gap-1 text-[11px] font-semibold text-ink-500 hover:text-rose-600 disabled:opacity-40">
            <Eraser className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
        <p className="mt-1 font-display text-[20px] font-extrabold text-ink-950 tabular-nums">{fmt(p.wsIds.size)} <span className="text-[12px] font-semibold text-ink-500">unique villages</span></p>
        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
          <Badge tone="gold">{p.ws.mandals.length} mandals ({wsMandalVillages} villages)</Badge>
          <Badge tone="slate">− {p.ws.excluded.length} excluded</Badge>
          <Badge tone="gold">+ {p.ws.extra.length} added</Badge>
        </div>
        <p className="mt-2 text-[10.5px] leading-4 text-ink-500">(Selected mandals − excluded) ∪ added, de-duplicated by Census village code.</p>
      </div>

      <div className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between">
          <SectionLabel>{showMandalList ? `Mandals (${mandalList.length})` : `Villages (${fmt(villageList.length)})`}</SectionLabel>
          {showMandalList ? (
            <button onClick={() => p.onSelectMandals(mandalList.map((m) => m.id))} className="text-[11px] font-semibold text-teal-500 hover:underline">
              Select all shown
            </button>
          ) : null}
        </div>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={showMandalList ? 'Search mandals or ACs' : 'Search village, mandal or Census code'}
            className="w-full rounded-xl border border-ink-200 bg-white py-2 pl-8 pr-3 text-[12.5px] focus:border-ink-400 focus:outline-none"
          />
        </div>
        <ul className="mt-2 max-h-[340px] space-y-0.5 overflow-y-auto pr-1">
          {showMandalList
            ? mandalList.map((m) => {
                const on = selectedM.has(m.id)
                return (
                  <li key={m.id}>
                    <button onClick={() => p.onToggleMandal(m.id)} className={cx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition', on ? 'bg-gold-500/15' : 'hover:bg-ink-50')}>
                      <span className={cx('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-gold-500 bg-gold-500 text-ink-950' : 'border-ink-300 bg-white')}>{on ? <Check className="h-3 w-3" strokeWidth={3} /> : null}</span>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: acColors[m.acId] }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-800">
                          {m.name}
                          {m.split ? <span title={`Split across ${m.acIds.length} ACs`} className="h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
                        </span>
                        <span className="block truncate text-[10.5px] text-ink-400">{m.acIds.map((a) => data.constituencies.find((c) => c.id === a)?.name).join(' + ')} · {m.villageCount} villages</span>
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums text-ink-500">{fmt(m.population)}</span>
                    </button>
                  </li>
                )
              })
            : villageList.slice(0, LIMIT).map((v) => {
                const viaMandal = selectedM.has(v.mandalId)
                const isExcluded = viaMandal && excluded.has(v.id)
                const isAdded = !viaMandal && extra.has(v.id)
                const on = (viaMandal && !isExcluded) || extra.has(v.id)
                return (
                  <li key={v.id}>
                    <button onClick={() => p.onToggleVillage(v.id)} className={cx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition', on ? 'bg-gold-500/15' : 'hover:bg-ink-50')}>
                      <span className={cx('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-gold-500 bg-gold-500 text-ink-950' : isExcluded ? 'border-ink-400 bg-ink-200 text-ink-600' : 'border-ink-300 bg-white')}>
                        {on ? <Check className="h-3 w-3" strokeWidth={3} /> : isExcluded ? <Minus className="h-3 w-3" strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-800">
                          <span className="truncate">{v.name}</span>
                          {isExcluded ? <Badge tone="slate">Excluded</Badge> : null}
                          {isAdded ? <Badge tone="gold"><Plus className="h-3 w-3" />Added</Badge> : null}
                          {v.urban ? <Badge tone="violet">Town</Badge> : null}
                        </span>
                        <span className="block truncate text-[10.5px] text-ink-400">{v.mandalName} · {v.acName} · {v.censusCode}</span>
                      </span>
                      <span className={cx('text-[11px] font-semibold tabular-nums', v.population ? 'text-ink-500' : 'text-ink-300')}>{v.population ? fmt(v.population) : 'uninhabited'}</span>
                    </button>
                  </li>
                )
              })}
        </ul>
        {!showMandalList && villageList.length > LIMIT ? (
          <p className="mt-1.5 text-[10.5px] text-ink-400">Showing first {LIMIT} of {fmt(villageList.length)}. Narrow with search or the filters.</p>
        ) : null}
      </div>

      <div>
        <SectionLabel className="flex items-center gap-1.5"><Layers className="h-3 w-3" /> Map layers</SectionLabel>
        <div className="mt-2 grid grid-cols-1 gap-1">
          {layerLabels.map((l) => (
            <label key={l.key} className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-700">
              <input type="checkbox" checked={p.layers[l.key]} onChange={(e) => p.onLayer(l.key, e.target.checked)} className="h-3.5 w-3.5 accent-[#d6a93b]" />
              {l.label}
            </label>
          ))}
          <label className="flex items-center gap-2 text-[12px] text-ink-300" title="No forest or river vector layer is in the supplied sources">
            <input type="checkbox" disabled className="h-3.5 w-3.5" /> Forests &amp; rivers <span className="text-[10.5px]">(no source layer supplied)</span>
          </label>
        </div>
      </div>

      <button onClick={p.onExport} className="flex items-center justify-center gap-2 rounded-xl bg-ink-900 px-3 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-ink-800">
        <Download className="h-4 w-4" /> {p.exportLabel}
      </button>
    </Card>
  )
}
