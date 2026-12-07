export type PartyKey = 'BRS' | 'INC' | 'BJP' | 'Others'
export type BcGroup = 'A' | 'B' | 'C' | 'D' | 'E' | 'unclassified'

export interface CasteProfile {
  source: string
  records: number
  religion: { hindu: number; muslim: number; christian: number; other: number; notStated: number }
  social: { sc: number; st: number; bcHindu: number; oc: number; muslim: number; christian: number; other: number; notStated: number }
  bcGroups: Record<BcGroup, number>
  bcSubcastes: Array<{ name: string; count: number; group: BcGroup }>
}

export interface Village {
  id: string
  censusCode: string
  name: string
  oldMandal: string
  mandalId: string
  mandalName: string
  acId: string
  acName: string
  pcName: string
  district: string
  areaType: 'Rural' | 'Urban' | 'Un-inhabited'
  unitType: string
  urban: boolean
  households: number
  population: number
  male: number
  female: number
  sc: number
  scMale: number
  scFemale: number
  st: number
  stMale: number
  stFemale: number
  scSt: number
  literate: number
  child06: number
  casteProfile: CasteProfile | null
  geometryStatus: 'matched' | 'alias' | 'no-polygon' | 'urban-no-polygon'
  bbox: [number, number, number, number] | null
  labelPoint: [number, number] | null
  muUnit: string
}

export interface Totals {
  population: number
  male: number
  female: number
  sc: number
  scMale: number
  scFemale: number
  st: number
  stMale: number
  stFemale: number
  households: number
  literate: number
  child06: number
  scSt: number
  urban: number
  rural: number
  scPct: number
  stPct: number
  scStPct: number
  urbanPct: number
  muslim: number | null
  muslimPct: number | null
  villageCount: number
  inhabited: number
  bbox: [number, number, number, number] | null
}

export interface RollSummary {
  christian: number
  hindu: number
  muslim: number
  records: number
  bc: number
  oc: number
}

export interface Mandal extends Totals {
  id: string
  name: string
  gisName: string
  district: string
  acIds: string[]
  acId: string
  acName: string
  pcName: string
  acPopulation: Record<string, number>
  oldMandals: string[]
  split: boolean
  rollSummary: RollSummary | null
  rollUnassigned: Record<string, number> | null
  labelPoint?: [number, number]
}

export interface Election2023 {
  electors: number
  votesPolled: number
  postal: number
  turnoutPct: number
  nota: number
  winner: { candidate: string; party: string; votes: number; votePct: number }
  runnerUp: { candidate: string; party: string; votes: number; votePct: number }
  margin: number
  parties: Record<PartyKey, number>
  candidates: Array<{ party: string; votes: number }>
}

export interface Ssr2025 {
  pollingStations: number
  male: number
  female: number
  thirdGender: number
  ordinary: number
  service: number
  total: number
}

export interface Constituency extends Totals {
  id: string
  no: number
  name: string
  reservation: string
  parliamentConstituency: string
  districts: string[]
  mandalIds: string[]
  mandalCount: number
  election2023: Election2023
  ssr2025: Ssr2025
  deviationPct: number
  populationSharePct: number
  labelPoint: [number, number]
}

export interface District extends Totals {
  name: string
  mandalCount: number
  acIds: string[]
}

export interface Region extends Totals {
  name: string
  mandalCount: number
  acCount: number
  electors2023: number
  votesPolled2023: number
  ssr2025: number
  pollingStations: number
}

export interface Town {
  code: string
  name: string
  mandals: string[]
  acId: string
  acName: string
  district: string
  population: number
  sc: number
  st: number
  villageIds: string[]
}

export interface LokSabha {
  year: number
  pc: string
  winner: string
  party: string
  votes: number
  runnerUp: string
  runnerUpParty: string
  runnerUpVotes: number
  margin: number
}

export interface DataIssue {
  category: string
  severity: 'high' | 'medium' | 'low'
  where: string
  found: string
  fixed: string
  evidence: string
}

export interface Dataset {
  meta: {
    title: string
    censusYear: number
    analysisYear: number
    generatedAt: string
    lokSabha: LokSabha[]
    casteCoverage: { villages: number; mandals: string[]; records: number }
    muslimCoverage: { mandals: number; acs: number }
    sources: Array<{ name: string; file: string; use: string }>
  }
  muslimUnits: Record<string, { villages: number; muslim: number | null; name: string }>
  region: Region
  districts: District[]
  constituencies: Constituency[]
  mandals: Mandal[]
  villages: Village[]
  towns: Town[]
}

export type SelectionMode = 'mandal' | 'village' | 'mixed'
export type MixedTab = 'mandals' | 'villages'
export type BasemapMode = 'light' | 'satellite' | 'google'
export type LayerKey = 'mandals' | 'villages' | 'acBorders' | 'districtBoundary' | 'labels'
export type LayerVisibility = Record<LayerKey, boolean>
export type DataTabKey = 'crosswalk' | 'booths' | 'audit'

export interface Workspace {
  mandals: string[]
  excluded: string[]
  extra: string[]
}
