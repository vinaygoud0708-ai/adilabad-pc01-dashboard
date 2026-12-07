import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, Eraser, LocateFixed, Shuffle, Trophy } from 'lucide-react'
import type { Constituency, Mandal } from '../types'
import type { Aggregate } from '../lib/aggregate'
import { acById, acColors, bcGroupLabels, data, partyColors } from '../lib/data'
import { cx, fmt, pct, signed } from '../lib/format'
import { Badge, Bar, Card, Note, Row, SectionLabel, Stat, StackBar } from './ui'

export type ScopeKind = 'region' | 'district' | 'ac' | 'mandal' | 'workspace'

interface Props {
  kind: ScopeKind
  eyebrow: string
  title: string
  agg: Aggregate
  ac: Constituency | null
  mandal: Mandal | null
  onLocate: () => void
  onClear: (() => void) | null
  onReallocate: (() => void) | null
}

const AVG = data.region.population / data.constituencies.length

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-t border-ink-100 pt-3.5">
      <div className="mb-2 flex items-center justify-between">
        <SectionLabel>{title}</SectionLabel>
        {right}
      </div>
      {children}
    </div>
  )
}

export function Inspector({ kind, eyebrow, title, agg, ac, mandal, onLocate, onClear, onReallocate }: Props) {
  const [showSubs, setShowSubs] = useState(false)
  const pop = agg.population || 1
  const official = kind === 'ac' || kind === 'region'
  const electors2023 = kind === 'ac' && ac ? ac.election2023.electors : kind === 'region' ? data.region.electors2023 : agg.estElectors2023
  const votes2023 = kind === 'ac' && ac ? ac.election2023.votesPolled : kind === 'region' ? data.region.votesPolled2023 : agg.estVotes2023
  const ssr = kind === 'ac' && ac ? ac.ssr2025.total : kind === 'region' ? data.region.ssr2025 : agg.estElectors2025
  const c = agg.caste
  const seatEq = agg.population / AVG
  const probable = agg.acShare[0]

  return (
    <Card className="flex flex-col gap-3.5 p-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-500">{eyebrow}</p>
            <h2 className="font-display text-[20px] font-extrabold leading-tight tracking-tight text-ink-950">{title}</h2>
          </div>
          <Badge tone={kind === 'workspace' ? 'gold' : kind === 'ac' ? 'blue' : kind === 'mandal' ? 'teal' : 'slate'}>
            {kind === 'workspace' ? (agg.mandalIds.length > 1 ? 'Combined' : 'Village selection') : kind === 'ac' ? (ac?.reservation === 'GEN' ? 'General seat' : `${ac?.reservation} reserved`) : kind === 'mandal' ? 'Mandal' : kind === 'district' ? 'District' : 'Region'}
          </Badge>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button onClick={onLocate} className="flex items-center gap-1.5 rounded-lg bg-ink-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-ink-800">
            <LocateFixed className="h-3.5 w-3.5" /> Locate {kind === 'workspace' ? 'selection' : kind === 'ac' ? 'AC' : kind}
          </button>
          {onClear ? (
            <button onClick={onClear} className="flex items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-700 hover:bg-ink-200">
              <Eraser className="h-3.5 w-3.5" /> Clear selection
            </button>
          ) : null}
          {onReallocate ? (
            <button onClick={onReallocate} className="flex items-center gap-1.5 rounded-lg bg-gold-500 px-2.5 py-1.5 text-[11.5px] font-bold text-ink-950 hover:bg-gold-400">
              <Shuffle className="h-3.5 w-3.5" /> Reallocation sandbox
            </button>
          ) : null}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1">
          {agg.districts.map((d) => <Badge key={d} tone="outline">{d}</Badge>)}
          {agg.acIds.slice(0, 6).map((a) => (
            <Badge key={a} tone="outline"><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[a] }} />{acById.get(a)?.name}</Badge>
          ))}
          <Badge tone="outline">{agg.mandalIds.length} mandal{agg.mandalIds.length === 1 ? '' : 's'}</Badge>
          <Badge tone="outline">Census 2011</Badge>
        </div>
      </div>

      {kind === 'workspace' && probable ? (
        <div className="rounded-xl border border-gold-500/30 bg-gradient-to-br from-gold-500/10 to-transparent p-3">
          <SectionLabel className="text-[#8a6415]">Probable constituency</SectionLabel>
          <p className="mt-1 font-display text-[16px] font-extrabold text-ink-950">{acById.get(probable.acId)?.name}</p>
          <p className="text-[11.5px] text-ink-600">
            {pct((probable.population / pop) * 100)} of the selection's population · {acById.get(probable.acId)?.parliamentConstituency} PC
          </p>
          {agg.acShare.length > 1 ? (
            <div className="mt-2 space-y-1">
              {agg.acShare.map((s) => (
                <div key={s.acId} className="flex items-center gap-2 text-[11px]">
                  <span className="w-28 truncate text-ink-600">{acById.get(s.acId)?.name}</span>
                  <Bar value={(s.population / pop) * 100} color={acColors[s.acId]} height="h-1.5" />
                  <span className="w-20 text-right tabular-nums text-ink-500">{fmt(s.population)}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Population" value={fmt(agg.population)} sub={`${fmt(agg.households)} households`} />
        <Stat label="Urban / Rural" value={`${pct(agg.urbanPct)} / ${pct(100 - agg.urbanPct)}`} sub={`${fmt(agg.urban)} urban`} />
        <Stat label="SC" value={fmt(agg.sc)} sub={pct(agg.scPct)} />
        <Stat label="ST" value={fmt(agg.st)} sub={pct(agg.stPct)} />
        <Stat label="SC + ST" value={fmt(agg.scSt)} sub={pct(agg.scStPct)} />
        <Stat label="Units" value={`${fmt(agg.villageCount)}`} sub={`${fmt(agg.inhabited)} inhabited villages/towns`} />
      </div>

      <Section title="Population composition">
        {[
          { label: 'Scheduled Castes', v: agg.scPct, color: '#2563eb', n: agg.sc },
          { label: 'Scheduled Tribes', v: agg.stPct, color: '#0f766e', n: agg.st },
          { label: 'Urban', v: agg.urbanPct, color: '#7c3aed', n: agg.urban },
        ].map((r) => (
          <div key={r.label} className="mb-2">
            <Row label={r.label} value={pct(r.v)} sub={fmt(r.n)} color={r.color} />
            <Bar value={r.v} color={r.color} />
          </div>
        ))}
        {agg.muslim !== null ? (
          <div className="mb-1">
            <Row label="Muslim (Census 2011)" value={pct(agg.muslimPct)} sub={fmt(agg.muslim)} color="#15803d" />
            <Bar value={agg.muslimPct} color="#15803d" />
          </div>
        ) : (
          <Note tone="slate">Muslim population: <b>unavailable</b> for this selection. Census gives it per 2011 tahsil, so it is shown only when the selection holds whole tahsils (all 10 ACs, {data.meta.muslimCoverage.mandals} mandals). No estimate is made.</Note>
        )}
      </Section>

      <Section title={official ? 'Electorate · official' : 'Electorate · estimated'}>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Electors 2023" value={fmt(electors2023)} />
          <Stat label="Votes polled" value={fmt(votes2023)} sub={official ? pct((votes2023 / electors2023) * 100, 2) + ' turnout' : undefined} />
          <Stat label="SSR-2025" value={fmt(ssr)} sub={kind === 'ac' && ac ? `${ac.ssr2025.pollingStations} polling stations` : kind === 'region' ? `${fmt(data.region.pollingStations)} PS` : undefined} />
        </div>
        {!official ? (
          <p className="mt-1.5 text-[10.5px] leading-4 text-ink-400">Estimates: each village gets its AC's official total × its share of the AC's 2011 population. ECI and CEO publish these only per whole AC.</p>
        ) : null}
      </Section>

      {kind === 'ac' && ac ? (
        <Section title="ECI 2023 result" right={<Badge tone="outline">AC {ac.no}</Badge>}>
          <div className="rounded-xl bg-ink-950 p-3 text-white">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gold-300"><Trophy className="h-3 w-3" /> Winner · {ac.election2023.winner.party}</p>
            <p className="font-display text-[15px] font-bold">{ac.election2023.winner.candidate}</p>
            <p className="text-[11.5px] text-ink-300">{fmt(ac.election2023.winner.votes)} votes ({pct(ac.election2023.winner.votePct, 2)}) · margin {fmt(ac.election2023.margin)}</p>
            <p className="mt-1.5 text-[11px] text-ink-300">Runner-up: {ac.election2023.runnerUp.candidate} ({ac.election2023.runnerUp.party}) {fmt(ac.election2023.runnerUp.votes)}</p>
          </div>
          <div className="mt-2.5">
            <StackBar parts={(['BRS', 'INC', 'BJP', 'Others'] as const).map((k) => ({ label: k, value: ac.election2023.parties[k], color: partyColors[k] }))} />
            <div className="mt-1.5 grid grid-cols-2 gap-x-4">
              {(['BRS', 'INC', 'BJP', 'Others'] as const).map((k) => (
                <Row key={k} label={k === 'Others' ? 'Others + NOTA' : k} value={fmt(ac.election2023.parties[k])} sub={pct((ac.election2023.parties[k] / ac.election2023.votesPolled) * 100)} color={partyColors[k]} />
              ))}
            </div>
          </div>
        </Section>
      ) : null}

      <Section title="Community & religion profile" right={c ? <Badge tone="amber">Partial coverage</Badge> : null}>
        {c ? (
          <>
            <Note tone="amber">
              Nirmal electoral roll: {fmt(c.records)} electors in {c.villagesWithProfile} of {agg.inhabited} inhabited villages here
              ({pct((c.populationCovered / pop) * 100, 0)} of population). Counts are electors, not Census population.
              {mandal?.rollUnassigned ? ` ${fmt(mandal.rollUnassigned.records)} more electors in this mandal live in hamlets with no confirmed parent village and are left out.` : ''}
            </Note>
            <div className="mt-2.5">
              <p className="mb-1 text-[11px] font-semibold text-ink-500">Religion</p>
              <StackBar parts={[
                { label: 'Hindu', value: c.religion.hindu, color: '#f97316' },
                { label: 'Muslim', value: c.religion.muslim, color: '#15803d' },
                { label: 'Christian', value: c.religion.christian, color: '#2563eb' },
                { label: 'Other / not stated', value: c.religion.other + c.religion.notStated, color: '#94a3b8' },
              ]} />
              <div className="mt-1 grid grid-cols-2 gap-x-4">
                <Row label="Hindu" value={pct((c.religion.hindu / c.records) * 100)} sub={fmt(c.religion.hindu)} color="#f97316" />
                <Row label="Muslim" value={pct((c.religion.muslim / c.records) * 100)} sub={fmt(c.religion.muslim)} color="#15803d" />
                <Row label="Christian" value={pct((c.religion.christian / c.records) * 100, 2)} sub={fmt(c.religion.christian)} color="#2563eb" />
                <Row label="Not stated" value={pct(((c.religion.other + c.religion.notStated) / c.records) * 100)} sub={fmt(c.religion.other + c.religion.notStated)} color="#94a3b8" />
              </div>
            </div>
            <div className="mt-2.5">
              <p className="mb-1 text-[11px] font-semibold text-ink-500">Social category</p>
              {[
                { k: 'SC', v: c.social.sc, color: '#2563eb' },
                { k: 'ST', v: c.social.st, color: '#0f766e' },
                { k: 'Hindu BC (total)', v: c.social.bcHindu, color: '#d6a93b' },
                { k: 'OC', v: c.social.oc, color: '#64748b' },
                { k: 'Muslim', v: c.social.muslim, color: '#15803d' },
                { k: 'Christian', v: c.social.christian, color: '#1d4ed8' },
                { k: 'Other / not recorded', v: c.social.other + c.social.notStated, color: '#cbd5e1' },
              ].map((r) => (
                <div key={r.k} className="flex items-center gap-2 py-0.5 text-[11.5px]">
                  <span className="w-32 shrink-0 text-ink-600">{r.k}</span>
                  <Bar value={(r.v / c.records) * 100} color={r.color} height="h-1.5" />
                  <span className="w-24 shrink-0 text-right tabular-nums"><b className="text-ink-900">{pct((r.v / c.records) * 100)}</b> <span className="text-ink-400">{fmt(r.v)}</span></span>
                </div>
              ))}
            </div>
            <div className="mt-2.5">
              <p className="mb-1 text-[11px] font-semibold text-ink-500">Hindu BC groups (G.O.Ms.No.3, 2014)</p>
              <div className="flex flex-wrap gap-1.5">
                {(['A', 'B', 'C', 'D', 'E', 'unclassified'] as const).map((g) => (
                  <span key={g} className={cx('rounded-lg px-2 py-1 text-[11px] font-semibold ring-1', g === 'unclassified' ? 'bg-ink-50 text-ink-500 ring-ink-200' : 'bg-gold-500/10 text-[#8a6415] ring-gold-500/30')}>
                    {bcGroupLabels[g]} · {fmt(c.bcGroups[g])} <span className="font-normal opacity-70">{pct((c.bcGroups[g] / (c.social.bcHindu || 1)) * 100, 0)}</span>
                  </span>
                ))}
              </div>
              <button onClick={() => setShowSubs((s) => !s)} className="mt-2 flex items-center gap-1 text-[11.5px] font-semibold text-teal-500 hover:underline">
                {showSubs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />} BC sub-castes ({c.bcSubcastes.length})
              </button>
              {showSubs ? (
                <div className="mt-1.5 max-h-64 overflow-y-auto rounded-lg border border-ink-100">
                  <table className="w-full text-[11.5px]">
                    <thead className="sticky top-0 bg-ink-50 text-left text-[10px] uppercase tracking-wider text-ink-400">
                      <tr><th className="px-2 py-1.5">Sub-caste</th><th className="px-2">Group</th><th className="px-2 text-right">Electors</th><th className="px-2 text-right">% BC</th></tr>
                    </thead>
                    <tbody>
                      {c.bcSubcastes.map((s) => (
                        <tr key={s.name} className="border-t border-ink-100">
                          <td className="px-2 py-1 text-ink-800">{s.name}</td>
                          <td className="px-2 text-ink-500">{bcGroupLabels[s.group]}</td>
                          <td className="px-2 text-right tabular-nums">{fmt(s.count)}</td>
                          <td className="px-2 text-right tabular-nums text-ink-500">{pct((s.count / (c.social.bcHindu || 1)) * 100)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <Note tone="slate">No religion or caste enumeration for this area. The only source is the Nirmal electoral roll covering 8 mandals: {data.meta.casteCoverage.mandals.join(', ')}.</Note>
        )}
      </Section>

      <Section title="SC / ST by sex">
        <div className="grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-xl bg-ink-50 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">SC</p>
            <Row label="Male" value={fmt(agg.scMale)} />
            <Row label="Female" value={fmt(agg.scFemale)} />
          </div>
          <div className="rounded-xl bg-ink-50 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">ST</p>
            <Row label="Male" value={fmt(agg.stMale)} />
            <Row label="Female" value={fmt(agg.stFemale)} />
          </div>
        </div>
        <div className="mt-2">
          <Row label="Total male / female" value={`${fmt(agg.male)} / ${fmt(agg.female)}`} sub={`${Math.round((agg.female / (agg.male || 1)) * 1000)} F per 1,000 M`} />
          <Row label="Literacy (age 7+)" value={pct((agg.literate / Math.max(agg.population - agg.child06, 1)) * 100)} sub={fmt(agg.literate)} />
        </div>
      </Section>

      <Section title="Delimitation context">
        <Row label="Share of region population" value={pct((agg.population / data.region.population) * 100, 2)} />
        <Row label="ACs represented" value={agg.acIds.length} />
        {kind === 'ac' && ac ? (
          <Row label="Deviation from average AC" value={signed(ac.deviationPct, 2)} sub={`avg ${fmt(AVG)}`} />
        ) : (
          <Row label="Seat-equivalents (÷ average AC)" value={seatEq.toFixed(3)} sub={`avg AC ${fmt(AVG)}`} />
        )}
        {kind === 'ac' && ac ? <Row label="Parliamentary constituency" value={ac.parliamentConstituency} /> : null}
      </Section>
    </Card>
  )
}
