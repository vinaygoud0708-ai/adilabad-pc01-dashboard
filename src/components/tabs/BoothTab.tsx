import { useMemo, useState } from 'react'
import { Download, Search, Vote, X } from 'lucide-react'
import type { Constituency } from '../../types'
import type { CsvColumn } from '../../lib/csv'
import { downloadCsv } from '../../lib/csv'
import { acColors, acShortName, data } from '../../lib/data'
import { cx, formatNumber, formatPct, todayStamp } from '../../lib/format'
import { Badge, CountBadge, InfoNote, PartyBadge } from '../ui'

interface BoothTabProps {
  acFilter: string
}

export function BoothTab({ acFilter }: BoothTabProps) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.constituencies.filter((ac) => {
      if (acFilter !== 'all' && ac.id !== acFilter) return false
      if (!q) return true
      return `${ac.name} ${ac.shortName} ${ac.reservation} ${ac.districts.join(' ')} ${ac.election2023.winner.candidate}`
        .toLowerCase()
        .includes(q)
    })
  }, [acFilter, query])

  const electors2025 = filtered.reduce((total, ac) => total + ac.electors2024.totalElectors, 0)
  const stations = filtered.reduce((total, ac) => total + ac.electors2024.pollingStations, 0)
  const electors2023 = filtered.reduce((total, ac) => total + ac.electors2023, 0)
  const votes2023 = filtered.reduce((total, ac) => total + ac.votesPolled2023, 0)

  const columns: Array<CsvColumn<Constituency>> = [
    { key: 'assembly_constituency', label: 'Assembly Constituency', value: (ac) => ac.name },
    { key: 'reservation', label: 'Reservation', value: (ac) => ac.reservation },
    { key: 'districts', label: 'Districts', value: (ac) => ac.districts.join('; ') },
    { key: 'polling_stations', label: 'Polling stations (SSR-2025)', value: (ac) => ac.electors2024.pollingStations },
    { key: 'male_electors', label: 'Male electors', value: (ac) => ac.electors2024.male },
    { key: 'female_electors', label: 'Female electors', value: (ac) => ac.electors2024.female },
    { key: 'third_gender_electors', label: 'Third-gender electors', value: (ac) => ac.electors2024.thirdGender },
    { key: 'total_electors_2025', label: 'Total electors (SSR-2025)', value: (ac) => ac.electors2024.totalElectors },
    { key: 'electors_2023', label: 'Electors (2023 Assembly)', value: (ac) => ac.electors2023 },
    { key: 'votes_polled_2023', label: 'Votes polled (2023)', value: (ac) => ac.votesPolled2023 },
    { key: 'turnout_2023', label: 'Turnout % (2023)', value: (ac) => ac.turnoutPct2023 },
    { key: 'winner_2023', label: '2023 winner', value: (ac) => ac.election2023.winner.candidate },
    { key: 'winner_party_2023', label: '2023 winner party', value: (ac) => ac.election2023.winner.party },
    { key: 'runner_up_2023', label: '2023 runner-up', value: (ac) => ac.election2023.runnerUp.candidate },
  ]

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[16px] font-extrabold tracking-tight text-ink-900">
            Electoral roll &amp; 2023 Assembly results
          </h3>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-4 text-ink-400">
            AC-level SSR-2025 elector summaries and official ECI 2023 Assembly results. No booth-level polling-station list
            was supplied, so this tab does not invent station rows or booth vote counts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`adilabad-electoral-roll-${todayStamp()}.csv`, filtered, columns)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 transition-colors hover:bg-ink-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export AC roll ({filtered.length})
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">Polling stations</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{formatNumber(stations)}</p>
          <p className="text-[9.5px] text-ink-400">SSR-2025 AC summary</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">SSR-2025 electors</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{formatNumber(electors2025)}</p>
          <p className="text-[9.5px] text-ink-400">in filtered ACs</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">2023 electors</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{formatNumber(electors2023)}</p>
          <p className="text-[9.5px] text-ink-400">ECI Assembly totals</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">2023 turnout</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">
            {electors2023 ? formatPct((votes2023 / electors2023) * 100) : '—'}
          </p>
          <p className="text-[9.5px] text-ink-400">{formatNumber(votes2023)} votes polled</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search AC, district, reservation or winner…"
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-7 text-[11px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear roll search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <Badge tone="outline">
          <CountBadge>{filtered.length}</CountBadge>
          ACs
        </Badge>
        <Badge tone="blue">
          <Vote className="h-3 w-3" />
          AC-level only
        </Badge>
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-200/70">
        <div className="overflow-x-auto [scrollbar-width:thin]">
          <table className="w-full min-w-[1080px] border-collapse text-left">
            <thead className="bg-ink-50/95">
              <tr className="border-b border-ink-200">
                {[
                  'AC',
                  'Reservation',
                  'Districts',
                  'Stations',
                  'Male',
                  'Female',
                  'Third gender',
                  'SSR-2025 electors',
                  '2023 electors',
                  '2023 votes',
                  'Turnout',
                  '2023 winner',
                ].map((heading) => (
                  <th
                    key={heading}
                    className={cx(
                      'whitespace-nowrap px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400',
                      ['Stations', 'Male', 'Female', 'Third gender', 'SSR-2025 electors', '2023 electors', '2023 votes', 'Turnout'].includes(heading) &&
                        'text-right',
                    )}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-[11.5px] text-ink-400">
                    No Assembly Constituencies match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ac) => (
                  <tr key={ac.id} className="border-b border-ink-100 last:border-0 hover:bg-gold-500/[0.04]">
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10.5px] font-semibold text-ink-800">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[ac.id] }} />
                        {acShortName(ac.id)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10px] text-ink-500">{ac.reservation}</td>
                    <td className="max-w-[190px] px-2.5 py-2 text-[10px] text-ink-500">
                      <span className="line-clamp-1">{ac.districts.join(' + ')}</span>
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.electors2024.pollingStations)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.electors2024.male)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.electors2024.female)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.electors2024.thirdGender)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink-800">
                      {formatNumber(ac.electors2024.totalElectors)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.electors2023)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(ac.votesPolled2023)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatPct(ac.turnoutPct2023)}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex items-center gap-1.5">
                        <PartyBadge party={ac.election2023.winner.party} />
                        <span className="max-w-[140px] truncate text-[10px] text-ink-600">
                          {ac.election2023.winner.candidate}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <InfoNote tone="blue">
          <strong className="font-semibold">Two different rolls.</strong> SSR-2025 electors come from the CEO Telangana
          summary; 2023 electors and votes are official ECI Assembly totals. They are shown side by side, never mixed into a
          single turnout.
        </InfoNote>
        <InfoNote tone="amber">
          <strong className="font-semibold">Booth list not supplied.</strong> Only AC-level summaries are available. No
          polling-station names, part numbers or booth-level votes are inferred. Winner and runner-up counts are published;
          remaining votes are grouped as Others.
        </InfoNote>
      </div>
    </div>
  )
}
