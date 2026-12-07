import type { Constituency, District, Mandal, Village } from '../types'
import { data } from './data'
import { allocateElectors, allocateVotes, effectiveMandalId } from './electorate'
import type { AllocationMap } from './electorate'
import { pctOf } from './format'

export interface Aggregate {
  population: number
  sc: number
  st: number
  scSt: number
  scPct: number | null
  stPct: number | null
  scStPct: number | null
  scMale: number | null
  scFemale: number | null
  stMale: number | null
  stFemale: number | null
  male: number | null
  female: number | null
  urban: number
  rural: number
  urbanPct: number | null
  ruralPct: number | null
  muslim: number | null
  muslimPct: number | null
  electors: number | null
  votesPolled: number | null
  turnoutPct: number | null
  electorsEstimated: boolean
  votesPolledEstimated: boolean
  boothElectors: number | null
  boothCount: number
  boothCoveredMandals: number
  mandalCount: number
  villageCount: number
}

function sumNullable<T>(items: T[], pick: (item: T) => number | null | undefined): number | null {
  const values = items.map(pick).filter((value): value is number => value !== null && value !== undefined)
  if (!values.length) return null
  return values.reduce((total, value) => total + value, 0)
}

function finished(
  partial: Omit<Aggregate, 'scPct' | 'stPct' | 'scStPct' | 'urbanPct' | 'ruralPct' | 'muslimPct'>,
): Aggregate {
  return {
    ...partial,
    scPct: pctOf(partial.sc, partial.population),
    stPct: pctOf(partial.st, partial.population),
    scStPct: pctOf(partial.scSt, partial.population),
    urbanPct: pctOf(partial.urban, partial.population),
    ruralPct: pctOf(partial.rural, partial.population),
    muslimPct: pctOf(partial.muslim, partial.population),
  }
}

export function aggregateMandals(mandals: Mandal[], allocations: AllocationMap = {}): Aggregate {
  const ids = new Set(mandals.map((mandal) => mandal.id))
  const villages = data.villages.filter((village) => ids.has(effectiveMandalId(village, allocations)))
  const result = {
    ...aggregateVillages(villages, allocations),
    mandalCount: mandals.length,
  }
  // Census Muslim population is available at mandal level (not village level).
  // Sum it only when every selected mandal carries data; otherwise leave null
  // so we never undercount by silently dropping mandals without data.
  const muslimValues = mandals.map((m) => m.muslim)
  if (muslimValues.every((v) => v !== null)) {
    result.muslim = muslimValues.reduce((a, b) => a + (b ?? 0), 0)
    result.muslimPct = pctOf(result.muslim, result.population)
  }
  return result
}

export function aggregateVillages(villages: Village[], allocations: AllocationMap = {}): Aggregate {
  const sum = (pick: (village: Village) => number): number =>
    villages.reduce((total, village) => total + pick(village), 0)
  const electors = sum(allocateElectors)
  const votesPolled = sum(allocateVotes)
  return finished({
    population: sum((village) => village.population),
    sc: sum((village) => village.sc),
    st: sum((village) => village.st),
    scSt: sum((village) => village.scSt),
    scMale: sumNullable(villages, (village) => village.scMale),
    scFemale: sumNullable(villages, (village) => village.scFemale),
    stMale: sumNullable(villages, (village) => village.stMale),
    stFemale: sumNullable(villages, (village) => village.stFemale),
    male: sumNullable(villages, (village) => village.male),
    female: sumNullable(villages, (village) => village.female),
    urban: villages.filter((village) => village.urban).reduce((total, village) => total + village.population, 0),
    rural: villages.filter((village) => !village.urban).reduce((total, village) => total + village.population, 0),
    muslim: null,
    electors,
    votesPolled,
    turnoutPct: electors ? (votesPolled / electors) * 100 : null,
    electorsEstimated: true,
    votesPolledEstimated: true,
    boothElectors: null,
    boothCount: 0,
    boothCoveredMandals: 0,
    mandalCount: new Set(villages.map((village) => effectiveMandalId(village, allocations))).size,
    villageCount: villages.length,
  })
}

export function aggregateConstituency(constituency: Constituency): Aggregate {
  return finished({
    population: constituency.population,
    sc: constituency.sc,
    st: constituency.st,
    scSt: constituency.scSt,
    scMale: constituency.scMale,
    scFemale: constituency.scFemale,
    stMale: constituency.stMale,
    stFemale: constituency.stFemale,
    male: constituency.male,
    female: constituency.female,
    urban: constituency.urban,
    rural: constituency.rural,
    muslim: constituency.muslim,
    electors: constituency.electors2023,
    votesPolled: constituency.votesPolled2023,
    turnoutPct: constituency.turnoutPct2023,
    electorsEstimated: constituency.electorsEstimated,
    votesPolledEstimated: constituency.electorsEstimated,
    boothElectors: constituency.boothElectors,
    boothCount: constituency.boothCount,
    boothCoveredMandals: constituency.boothMandalsCovered,
    mandalCount: constituency.mandalCount,
    villageCount: 0,
  })
}

export function aggregateDistrict(district: District): Aggregate {
  return finished({
    population: district.population,
    sc: district.sc,
    st: district.st,
    scSt: district.scSt,
    scMale: district.scMale,
    scFemale: district.scFemale,
    stMale: district.stMale,
    stFemale: district.stFemale,
    male: district.male,
    female: district.female,
    urban: district.urban,
    rural: district.rural,
    muslim: district.muslim,
    electors: district.electors2023,
    votesPolled: district.votesPolled2023,
    turnoutPct: district.turnoutPct2023,
    electorsEstimated: district.electorsEstimated,
    votesPolledEstimated: district.electorsEstimated,
    boothElectors: district.boothElectors,
    boothCount: district.boothCount,
    boothCoveredMandals: district.boothCoverageMandals,
    mandalCount: district.mandalCount,
    villageCount: 0,
  })
}
