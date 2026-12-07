import type { BcGroup, CasteProfile, Totals, Village, Workspace } from '../types'
import { acById, data, villagesByMandal } from './data'

/** Final workspace = (villages of selected mandals − excluded) ∪ extra, unique by Village_ID. */
export function resolveWorkspace(ws: Workspace): string[] {
  const ids = new Set<string>()
  const excluded = new Set(ws.excluded)
  for (const m of ws.mandals) for (const v of villagesByMandal.get(m) ?? []) if (!excluded.has(v.id)) ids.add(v.id)
  for (const id of ws.extra) ids.add(id)
  return [...ids]
}

export interface CasteTotals {
  villagesWithProfile: number
  inhabitedVillages: number
  populationCovered: number
  records: number
  religion: CasteProfile['religion']
  social: CasteProfile['social']
  bcGroups: Record<BcGroup, number>
  bcSubcastes: Array<{ name: string; count: number; group: BcGroup }>
}

export interface Aggregate extends Totals {
  ids: string[]
  acIds: string[]
  mandalIds: string[]
  districts: string[]
  caste: CasteTotals | null
  /** Electors / votes apportioned from whole-AC totals by population share: estimates. */
  estElectors2025: number
  estElectors2023: number
  estVotes2023: number
  acShare: Array<{ acId: string; population: number; villages: number }>
}

export function aggregate(villages: Village[]): Aggregate {
  const seen = new Set<string>()
  const vs: Village[] = []
  for (const v of villages) if (!seen.has(v.id)) { seen.add(v.id); vs.push(v) }
  const t = {
    population: 0, male: 0, female: 0, sc: 0, scMale: 0, scFemale: 0, st: 0, stMale: 0, stFemale: 0,
    households: 0, literate: 0, child06: 0, urban: 0,
  }
  const units = new Map<string, number>()
  const acs = new Map<string, { population: number; villages: number }>()
  const mandals = new Set<string>()
  const districts = new Set<string>()
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  let est25 = 0, est23 = 0, estV = 0
  const caste: CasteTotals = {
    villagesWithProfile: 0, inhabitedVillages: 0, populationCovered: 0, records: 0,
    religion: { hindu: 0, muslim: 0, christian: 0, other: 0, notStated: 0 },
    social: { sc: 0, st: 0, bcHindu: 0, oc: 0, muslim: 0, christian: 0, other: 0, notStated: 0 },
    bcGroups: { A: 0, B: 0, C: 0, D: 0, E: 0, unclassified: 0 },
    bcSubcastes: [],
  }
  const subs = new Map<string, { count: number; group: BcGroup }>()
  for (const v of vs) {
    for (const k of Object.keys(t) as Array<keyof typeof t>) {
      if (k === 'urban') continue
      t[k] += v[k] as number
    }
    if (v.urban) t.urban += v.population
    units.set(v.muUnit, (units.get(v.muUnit) ?? 0) + 1)
    const a = acs.get(v.acId) ?? { population: 0, villages: 0 }
    a.population += v.population
    a.villages += 1
    acs.set(v.acId, a)
    mandals.add(v.mandalId)
    districts.add(v.district)
    if (v.bbox) {
      x0 = Math.min(x0, v.bbox[0]); y0 = Math.min(y0, v.bbox[1]); x1 = Math.max(x1, v.bbox[2]); y1 = Math.max(y1, v.bbox[3])
    }
    const ac = acById.get(v.acId)!
    const share = ac.population ? v.population / ac.population : 0
    est25 += share * ac.ssr2025.total
    est23 += share * ac.election2023.electors
    estV += share * ac.election2023.votesPolled
    if (v.population > 0) caste.inhabitedVillages += 1
    const p = v.casteProfile
    if (p) {
      caste.villagesWithProfile += 1
      caste.populationCovered += v.population
      caste.records += p.records
      for (const k of Object.keys(caste.religion) as Array<keyof CasteProfile['religion']>) caste.religion[k] += p.religion[k] ?? 0
      for (const k of Object.keys(caste.social) as Array<keyof CasteProfile['social']>) caste.social[k] += p.social[k] ?? 0
      for (const k of Object.keys(caste.bcGroups) as BcGroup[]) caste.bcGroups[k] += p.bcGroups[k] ?? 0
      for (const s of p.bcSubcastes) {
        const e = subs.get(s.name) ?? { count: 0, group: s.group }
        e.count += s.count
        subs.set(s.name, e)
      }
    }
  }
  caste.bcSubcastes = [...subs.entries()].map(([name, e]) => ({ name, ...e })).sort((a, b) => b.count - a.count)

  // Muslim population is exact only when every touched Census unit is fully inside the selection.
  let muslim: number | null = 0
  for (const [k, n] of units) {
    const u = data.muslimUnits[k]
    if (!u || u.muslim === null || u.villages !== n) { muslim = null; break }
    muslim += u.muslim
  }
  if (vs.length === 0) muslim = null
  const pop = t.population || 1
  return {
    ...t,
    scSt: t.sc + t.st,
    rural: t.population - t.urban,
    scPct: (t.sc / pop) * 100,
    stPct: (t.st / pop) * 100,
    scStPct: ((t.sc + t.st) / pop) * 100,
    urbanPct: (t.urban / pop) * 100,
    muslim,
    muslimPct: muslim === null ? null : (muslim / pop) * 100,
    villageCount: vs.length,
    inhabited: caste.inhabitedVillages,
    bbox: Number.isFinite(x0) ? [x0, y0, x1, y1] : null,
    ids: vs.map((v) => v.id),
    acIds: [...acs.keys()],
    mandalIds: [...mandals],
    districts: [...districts].sort(),
    caste: caste.villagesWithProfile ? caste : null,
    estElectors2025: est25,
    estElectors2023: est23,
    estVotes2023: estV,
    acShare: [...acs.entries()].map(([acId, a]) => ({ acId, ...a })).sort((a, b) => b.population - a.population),
  }
}
