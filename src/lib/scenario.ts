import type { Aggregate } from './aggregate'
import { data } from './data'
import {
  allocateElectors,
  allocateVotes,
  effectiveAcId,
  effectiveDistrict,
  effectiveMandalId,
} from './electorate'
import type { AllocationMap } from './electorate'
import { pctOf } from './format'

export interface ScenarioTotals {
  population: number
  male: number
  female: number
  sc: number
  st: number
  urban: number
  rural: number
  electors: number
  votesPolled: number
  turnoutPct: number | null
  villageCount: number
  mandalCount: number
  districts: string[]
}

export interface ScenarioModel {
  baseline: boolean
  allocations: AllocationMap
  acTotals: Map<string, ScenarioTotals>
  mandalTotals: Map<string, ScenarioTotals>
  districtTotals: Map<string, ScenarioTotals>
  pcTotals: ScenarioTotals
  mandalPrimaryAc: Map<string, string>
  movedVillageIds: Set<string>
  movedPopulation: number
  movedVillageCount: number
  affectedAcIds: string[]
}

interface Accumulator {
  population: number
  male: number
  female: number
  sc: number
  st: number
  urban: number
  rural: number
  electors: number
  votesPolled: number
  villageCount: number
  mandalIds: Set<string>
  districts: Set<string>
  acPopulation: Map<string, number>
}

function emptyAccumulator(): Accumulator {
  return {
    population: 0,
    male: 0,
    female: 0,
    sc: 0,
    st: 0,
    urban: 0,
    rural: 0,
    electors: 0,
    votesPolled: 0,
    villageCount: 0,
    mandalIds: new Set(),
    districts: new Set(),
    acPopulation: new Map(),
  }
}

function add(acc: Accumulator, village: (typeof data.villages)[number], acId: string, mandalId: string, district: string) {
  acc.population += village.population
  acc.male += village.male ?? 0
  acc.female += village.female ?? 0
  acc.sc += village.sc
  acc.st += village.st
  if (village.urban) acc.urban += village.population
  else acc.rural += village.population
  acc.electors += allocateElectors(village)
  acc.votesPolled += allocateVotes(village)
  acc.villageCount += 1
  acc.mandalIds.add(mandalId)
  acc.districts.add(district)
  acc.acPopulation.set(acId, (acc.acPopulation.get(acId) ?? 0) + village.population)
}

function finalise(acc: Accumulator): ScenarioTotals {
  return {
    population: acc.population,
    male: acc.male,
    female: acc.female,
    sc: acc.sc,
    st: acc.st,
    urban: acc.urban,
    rural: acc.rural,
    electors: acc.electors,
    votesPolled: acc.votesPolled,
    turnoutPct: acc.electors ? (acc.votesPolled / acc.electors) * 100 : null,
    villageCount: acc.villageCount,
    mandalCount: acc.mandalIds.size,
    districts: Array.from(acc.districts),
  }
}

export function buildScenario(allocations: AllocationMap): ScenarioModel {
  const acAcc = new Map<string, Accumulator>()
  const mandalAcc = new Map<string, Accumulator>()
  const districtAcc = new Map<string, Accumulator>()
  const pcAcc = emptyAccumulator()
  const mandalAcPopulation = new Map<string, Map<string, number>>()
  const movedVillageIds = new Set<string>()
  const affectedAcIds = new Set<string>()
  let movedPopulation = 0
  let movedVillageCount = 0

  for (const ac of data.constituencies) acAcc.set(ac.id, emptyAccumulator())
  for (const mandal of data.mandals) mandalAcc.set(mandal.id, emptyAccumulator())
  for (const district of data.district.districts) districtAcc.set(district, emptyAccumulator())

  for (const village of data.villages) {
    const acId = effectiveAcId(village, allocations)
    const mandalId = effectiveMandalId(village, allocations)
    const district = effectiveDistrict(village, allocations)

    add(acAcc.get(acId) ?? (acAcc.set(acId, emptyAccumulator()).get(acId) as Accumulator), village, acId, mandalId, district)
    add(
      mandalAcc.get(mandalId) ?? (mandalAcc.set(mandalId, emptyAccumulator()).get(mandalId) as Accumulator),
      village,
      acId,
      mandalId,
      district,
    )
    add(
      districtAcc.get(district) ?? (districtAcc.set(district, emptyAccumulator()).get(district) as Accumulator),
      village,
      acId,
      mandalId,
      district,
    )
    add(pcAcc, village, acId, mandalId, district)

    const perAc = mandalAcPopulation.get(mandalId) ?? new Map<string, number>()
    perAc.set(acId, (perAc.get(acId) ?? 0) + village.population)
    mandalAcPopulation.set(mandalId, perAc)

    if (allocations[village.id]) {
      movedVillageIds.add(village.id)
      movedVillageCount += 1
      movedPopulation += village.population
      affectedAcIds.add(village.acId)
      affectedAcIds.add(acId)
    }
  }

  const mandalPrimaryAc = new Map<string, string>()
  for (const mandal of data.mandals) {
    const perAc = mandalAcPopulation.get(mandal.id)
    if (!perAc || perAc.size === 0) {
      mandalPrimaryAc.set(mandal.id, mandal.acId)
      continue
    }
    const winner = Array.from(perAc.entries()).sort((a, b) => b[1] - a[1])[0]
    mandalPrimaryAc.set(mandal.id, winner[0])
  }

  return {
    baseline: movedVillageIds.size === 0,
    allocations,
    acTotals: new Map(Array.from(acAcc.entries()).map(([id, acc]) => [id, finalise(acc)])),
    mandalTotals: new Map(Array.from(mandalAcc.entries()).map(([id, acc]) => [id, finalise(acc)])),
    districtTotals: new Map(Array.from(districtAcc.entries()).map(([id, acc]) => [id, finalise(acc)])),
    pcTotals: finalise(pcAcc),
    mandalPrimaryAc,
    movedVillageIds,
    movedPopulation,
    movedVillageCount,
    affectedAcIds: Array.from(affectedAcIds),
  }
}

/** Combine several scenario total sets (for multi-mandal selections). */
export function combineScenarioTotals(items: ScenarioTotals[]): ScenarioTotals {
  const acc = emptyAccumulator()
  for (const item of items) {
    acc.population += item.population
    acc.male += item.male
    acc.female += item.female
    acc.sc += item.sc
    acc.st += item.st
    acc.urban += item.urban
    acc.rural += item.rural
    acc.electors += item.electors
    acc.votesPolled += item.votesPolled
    acc.villageCount += item.villageCount
    item.districts.forEach((district) => acc.districts.add(district))
  }
  return {
    population: acc.population,
    male: acc.male,
    female: acc.female,
    sc: acc.sc,
    st: acc.st,
    urban: acc.urban,
    rural: acc.rural,
    electors: acc.electors,
    votesPolled: acc.votesPolled,
    turnoutPct: acc.electors ? (acc.votesPolled / acc.electors) * 100 : null,
    villageCount: acc.villageCount,
    mandalCount: items.reduce((total, item) => total + item.mandalCount, 0),
    districts: Array.from(acc.districts),
  }
}

/** Convert a scenario total set into the shared Aggregate shape used by the UI. */
export function scenarioAggregate(totals: ScenarioTotals, opts?: { estimated?: boolean; mandalCount?: number }): Aggregate {
  const estimated = opts?.estimated ?? true
  const scSt = totals.sc + totals.st
  return {
    population: totals.population,
    sc: totals.sc,
    st: totals.st,
    scSt,
    scPct: pctOf(totals.sc, totals.population),
    stPct: pctOf(totals.st, totals.population),
    scStPct: pctOf(scSt, totals.population),
    scMale: null,
    scFemale: null,
    stMale: null,
    stFemale: null,
    male: totals.male,
    female: totals.female,
    urban: totals.urban,
    rural: totals.rural,
    urbanPct: pctOf(totals.urban, totals.population),
    ruralPct: pctOf(totals.rural, totals.population),
    muslim: null,
    muslimPct: null,
    electors: totals.electors,
    votesPolled: totals.votesPolled,
    turnoutPct: totals.turnoutPct,
    electorsEstimated: estimated,
    votesPolledEstimated: estimated,
    boothElectors: null,
    boothCount: 0,
    boothCoveredMandals: 0,
    mandalCount: opts?.mandalCount ?? totals.mandalCount,
    villageCount: totals.villageCount,
  }
}
