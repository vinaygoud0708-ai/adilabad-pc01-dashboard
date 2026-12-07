import type { BcGroup, CasteProfile, Village } from '../types'

export interface SubcasteTotal {
  name: string
  count: number
  group: BcGroup
}

export interface DemographicProfile {
  records: number
  villagesWithProfile: number
  villagesTotal: number
  populationCovered: number
  populationTotal: number
  religion: CasteProfile['religion']
  social: CasteProfile['social']
  bcGroups: Record<BcGroup, number>
  bcSubcastes: SubcasteTotal[]
}

const emptyReligion = (): CasteProfile['religion'] => ({
  hindu: 0,
  muslim: 0,
  christian: 0,
  other: 0,
  notStated: 0,
})

const emptySocial = (): CasteProfile['social'] => ({
  sc: 0,
  st: 0,
  bcHindu: 0,
  oc: 0,
  muslim: 0,
  christian: 0,
  other: 0,
})

const emptyGroups = (): Record<BcGroup, number> => ({
  A: 0,
  B: 0,
  C: 0,
  D: 0,
  E: 0,
  unclassified: 0,
})

/**
 * Aggregate the village-level religion/community profiles for a workspace.
 * Villages without a profile are excluded from the counts but stay in the
 * denominators, so the UI can show exactly how much of the selection is
 * covered instead of implying a region-wide total.
 */
export function aggregateDemographics(villages: Village[]): DemographicProfile {
  const religion = emptyReligion()
  const social = emptySocial()
  const bcGroups = emptyGroups()
  const subcastes = new Map<string, SubcasteTotal>()
  let records = 0
  let villagesWithProfile = 0
  let populationCovered = 0
  let populationTotal = 0

  for (const village of villages) {
    populationTotal += village.population
    const profile = village.casteProfile
    if (!profile) continue
    villagesWithProfile += 1
    populationCovered += village.population
    records += profile.records
    for (const key of Object.keys(religion) as Array<keyof typeof religion>) {
      religion[key] += profile.religion[key] ?? 0
    }
    for (const key of Object.keys(social) as Array<keyof typeof social>) {
      social[key] += profile.social[key] ?? 0
    }
    for (const key of Object.keys(bcGroups) as BcGroup[]) {
      bcGroups[key] += profile.bcGroups[key] ?? 0
    }
    for (const item of profile.bcSubcastes) {
      const current = subcastes.get(item.name)
      if (current) current.count += item.count
      else subcastes.set(item.name, { name: item.name, count: item.count, group: item.group })
    }
  }

  return {
    records,
    villagesWithProfile,
    villagesTotal: villages.length,
    populationCovered,
    populationTotal,
    religion,
    social,
    bcGroups,
    bcSubcastes: Array.from(subcastes.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    ),
  }
}

export const bcGroupOrder: BcGroup[] = ['A', 'B', 'C', 'D', 'E', 'unclassified']

export const bcGroupLabels: Record<BcGroup, string> = {
  A: 'BC-A',
  B: 'BC-B',
  C: 'BC-C',
  D: 'BC-D',
  E: 'BC-E',
  unclassified: 'Unclassified BC',
}

export const bcGroupDescriptions: Record<BcGroup, string> = {
  A: 'Aboriginal, nomadic and semi-nomadic communities',
  B: 'Vocational groups',
  C: 'SC converts to Christianity',
  D: 'Other backward classes',
  E: 'Muslim backward classes',
  unclassified: 'Sub-caste not matched to the Telangana BC list',
}

export function religionTotal(profile: CasteProfile['religion']): number {
  return profile.hindu + profile.muslim + profile.christian + profile.other + profile.notStated
}

export function socialTotal(profile: CasteProfile['social']): number {
  return (
    profile.sc +
    profile.st +
    profile.bcHindu +
    profile.oc +
    profile.muslim +
    profile.christian +
    profile.other
  )
}

/** True when a village can contribute religion / community figures. */
export function hasCasteProfile(village: Village): boolean {
  return Boolean(village.casteProfile && village.casteProfile.records > 0)
}
