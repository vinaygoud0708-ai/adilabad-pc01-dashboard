import { useMemo, useState } from 'react'
import { Download, Search, SlidersHorizontal, X } from 'lucide-react'
import type { CsvColumn } from '../../lib/csv'
import { downloadCsv } from '../../lib/csv'
import type { Mandal } from '../../types'
import { acColors, acShortName, data } from '../../lib/data'
import { cx, formatNumber, formatPct, formatSignedPct, todayStamp } from '../../lib/format'
import { Badge, CountBadge, InfoNote, PartyBadge, StatusPill } from '../ui'

type StatusFilter = 'all' | 'current' | 'split'

interface CrosswalkTabProps {
  acFilter: string
  districtFilter: string
  onAcFilter: (id: string) => void
}

function matchesStatus(status: StatusFilter, mandal: Mandal): boolean {
  if (status === 'all') return true
  if (status === 'current') return mandal.splitAcNames.length === 0
  return mandal.splitAcNames.length > 0
}

export function CrosswalkTab({ acFilter, districtFilter, onAcFilter }: CrosswalkTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')

  const scoped = data.mandals.filter(
    (mandal) =>
      (acFilter === 'all' || mandal.acId === acFilter || mandal.acIds.includes(acFilter)) &&
      (districtFilter === 'all' || mandal.district === districtFilter),
  )
  const filtered = scoped.filter((mandal) => {
    if (!matchesStatus(statusFilter, mandal)) return false
    if (!query.trim()) return true
    const haystack = `${mandal.name} ${mandal.acName} ${mandal.district} ${mandal.splitAcNames.join(' ')}`
    return haystack.toLowerCase().includes(query.trim().toLowerCase())
  })

  const splitCount = data.mandals.filter((mandal) => mandal.splitAcNames.length > 0).length
  const currentCount = data.mandals.length - splitCount
  const splitNames = data.mandals
    .filter((mandal) => mandal.splitAcNames.length > 0)
    .map((mandal) => `${mandal.name} (${mandal.splitAcNames.join(' / ')})`)

  const columns: Array<CsvColumn<Mandal>> = [
    { key: 'assembly_constituency', label: 'Assembly Constituency', value: (mandal) => mandal.acName },
    { key: 'mandal', label: 'Mandal', value: (mandal) => mandal.name },
    { key: 'district', label: 'District', value: (mandal) => mandal.district },
    { key: 'population_2011', label: 'Population 2011', value: (mandal) => mandal.population },
    { key: 'sc_pct_2011', label: 'SC % 2011', value: (mandal) => mandal.scPct ?? '' },
    { key: 'st_pct_2011', label: 'ST % 2011', value: (mandal) => mandal.stPct ?? '' },
    { key: 'urban_pct_2011', label: 'Urban % 2011', value: (mandal) => mandal.urbanPct ?? '' },
    { key: 'census_village_rows', label: 'Census village rows', value: (mandal) => mandal.censusVillageRows },
    {
      key: 'boundary_status',
      label: 'Boundary status',
      value: (mandal) =>
        mandal.splitAcNames.length ? `Spans ${mandal.splitAcNames.join(' / ')}` : 'Single AC',
    },
    { key: 'label_lng', label: 'Label longitude', value: (mandal) => mandal.labelPoint[0] },
    { key: 'label_lat', label: 'Label latitude', value: (mandal) => mandal.labelPoint[1] },
  ]

  const acTypeahead = useMemo(
    () => data.constituencies.map((ac) => ({
      ...ac,
      members: data.mandals.filter((mandal) => mandal.acId === ac.id).length,
    })),
    [],
  )

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[16px] font-extrabold tracking-tight text-ink-900">
            Assembly Constituency → mandal crosswalk
          </h3>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-4 text-ink-400">
            All {data.mandals.length} current (2025) mandals are retained across the {data.constituencies.length} ACs.{' '}
            {splitCount} mandal{splitCount === 1 ? '' : 's'} carry village rows in two ACs. Village rows keep their own AC;
            the mandal fill uses the majority AC and is flagged, never forced into a single silent bucket.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`adilabad-ac-mandal-crosswalk-${todayStamp()}.csv`, filtered, columns)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 transition-colors hover:bg-ink-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export crosswalk ({filtered.length})
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {acTypeahead.map((ac) => {
          const active = acFilter === ac.id
          return (
            <button
              key={ac.id}
              type="button"
              onClick={() => onAcFilter(active ? 'all' : ac.id)}
              className={cx(
                'group rounded-xl border p-3 text-left transition-all',
                active
                  ? 'border-ink-800 bg-ink-900 text-white shadow-lift'
                  : 'border-ink-200/70 bg-white text-ink-800 shadow-card hover:-translate-y-0.5 hover:shadow-lift',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? '#f2d27a' : acColors[ac.id] }} />
                  {ac.name}
                </span>
                {active ? <Badge tone="gold">Filtered</Badge> : <PartyBadge party={ac.election2023.winner.party} />}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>2011 population</p>
                  <p className="text-[13px] font-semibold tabular-nums">{formatNumber(ac.population)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>2023 electors</p>
                  <p className="text-[13px] font-semibold tabular-nums">{formatNumber(ac.electors2023)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>Turnout</p>
                  <p className="text-[12px] font-semibold tabular-nums">{formatPct(ac.turnoutPct2023)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>Deviation</p>
                  <p className={cx('text-[12px] font-semibold tabular-nums', !active && Math.abs(ac.deviationFromAveragePct) > 10 && 'text-amber-700')}>
                    {formatSignedPct(ac.deviationFromAveragePct, 1)}
                  </p>
                </div>
              </div>
              <p className={cx('mt-2 text-[9.5px]', active ? 'text-white/45' : 'text-ink-400')}>
                {ac.members} mandals · {ac.districts.join(' + ')}
              </p>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-ink-200 bg-ink-50/60 p-0.5">
          {(
            [
              ['all', 'All mandals', data.mandals.length],
              ['current', 'Single AC', currentCount],
              ['split', 'Spanning two ACs', splitCount],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors',
                statusFilter === key ? 'bg-white text-ink-800 shadow-sm' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              {label}
              <CountBadge>{count}</CountBadge>
            </button>
          ))}
        </div>
        <div className="relative min-w-[190px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search mandal, AC or district…"
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-7 text-[11px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear crosswalk search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <Badge tone="outline">
          <SlidersHorizontal className="h-3 w-3" />
          {filtered.length} of {scoped.length} rows
        </Badge>
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-200/70">
        <div className="max-h-[430px] overflow-auto [scrollbar-width:thin]">
          <table className="min-w-[960px] w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-ink-50/95 backdrop-blur">
              <tr className="border-b border-ink-200">
                {[
                  'AC',
                  'Mandal',
                  'District',
                  'Population 2011',
                  'SC %',
                  'ST %',
                  'Urban %',
                  'Village rows',
                  'Boundary',
                ].map((heading) => (
                  <th
                    key={heading}
                    className={cx(
                      'whitespace-nowrap px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400',
                      ['Population 2011', 'SC %', 'ST %', 'Urban %', 'Village rows'].includes(heading) && 'text-right',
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
                  <td colSpan={9} className="px-4 py-10 text-center text-[11.5px] text-ink-400">
                    No mandals match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((mandal) => (
                  <tr key={mandal.id} className="border-b border-ink-100 last:border-0 hover:bg-gold-500/[0.04]">
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10.5px] font-medium text-ink-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[mandal.acId] }} />
                        {acShortName(mandal.acId)}
                      </span>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="text-[10.5px] font-semibold text-ink-800">{mandal.name}</p>
                      {mandal.splitAcNames.length ? (
                        <p className="text-[9px] text-amber-700">Also in {mandal.splitAcNames.filter((name) => name !== mandal.acName).join(', ')}</p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10.5px] text-ink-600">{mandal.district}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                      {formatNumber(mandal.population)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatPct(mandal.scPct)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatPct(mandal.stPct)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatPct(mandal.urbanPct)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{mandal.censusVillageRows}</td>
                    <td className="px-2.5 py-2">
                      <StatusPill status={mandal.splitAcNames.length ? 'overlap' : 'current'} />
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
          <strong className="font-semibold">Boundary basis.</strong> Mandal polygons come from the 2025
          TS_Mandal_Boundary_621 shapefile (UTM 44N, reprojected to WGS84). Population is the sum of the 2011 Census
          village/town rows assigned to each current mandal.
        </InfoNote>
        <InfoNote tone="amber">
          <strong className="font-semibold">Split mandals.</strong> {splitNames.join(', ')} have village rows in two ACs.
          Their polygon colour follows the majority AC and no synthetic split population is created.
        </InfoNote>
      </div>
    </div>
  )
}
