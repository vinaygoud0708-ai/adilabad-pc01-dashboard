import type { Village } from '../types'
import { acById, mandalById } from './data'

export interface Allocation {
  acId: string
  mandalId: string
}

export type AllocationMap = Record<string, Allocation>

/** Effective AC after any reallocation scenario moves. */
export function effectiveAcId(village: Village, allocations: AllocationMap): string {
  return allocations[village.id]?.acId ?? village.acId
}

/** Effective mandal after any reallocation scenario moves. */
export function effectiveMandalId(village: Village, allocations: AllocationMap): string {
  return allocations[village.id]?.mandalId ?? village.mandalId
}

/** Effective district follows the effective mandal; district boundaries are administrative. */
export function effectiveDistrict(village: Village, allocations: AllocationMap): string {
  return mandalById.get(effectiveMandalId(village, allocations))?.district ?? village.district
}

/** Name of the effective AC, used in lists and the map legend. */
export function effectiveAcName(village: Village, allocations: AllocationMap): string {
  return acById.get(effectiveAcId(village, allocations))?.name ?? village.acName
}

/**
 * 2023 Assembly electors are published only at AC level. A village's electors are
 * therefore allocated from its *baseline* AC in proportion to its 2011 population.
 * Across a full AC the allocations sum back to the official ECI total.
 */
export function allocateElectors(village: Village): number {
  const ac = acById.get(village.acId)
  if (!ac || !ac.population) return 0
  return (village.population / ac.population) * ac.electors2023
}

/** Votes polled follow the same population-proportional allocation as electors. */
export function allocateVotes(village: Village): number {
  const ac = acById.get(village.acId)
  if (!ac || !ac.population) return 0
  return (village.population / ac.population) * ac.votesPolled2023
}

/** SSR-2025 electors, allocated the same way and clearly labelled as an estimate. */
export function allocateSsrElectors(village: Village): number {
  const ac = acById.get(village.acId)
  if (!ac || !ac.population) return 0
  return (village.population / ac.population) * ac.electors2024.totalElectors
}
