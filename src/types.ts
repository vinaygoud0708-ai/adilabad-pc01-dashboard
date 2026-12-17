export type PartyKey = 'BRS' | 'INC' | 'BJP' | 'Others'

export type Form20Shares = Record<PartyKey, number>

export type Form20Status = 'current' | 'cross_district' | 'overlap' | 'unmatched'

export interface Form20Unit {
  id: string
  form20Name: string
  acId: string
  acName: string
  acBlockLabel: string
  mandalId: string | null
  status: Form20Status
  actualDistrict: string | null
  note: string
  election2023: Form20Shares
  election2024: Form20Shares
}

export type VillageGeometryStatus = 'matched' | 'alias' | 'no-polygon' | 'urban-no-polygon'

export type BcGroup = 'A' | 'B' | 'C' | 'D' | 'E' | 'unclassified'

export interface CasteSubcaste {
  name: string
  count: number
  group: BcGroup
}

/**
 * Person-level religion / community profile for a village. Counts are records
 * on the Nirmal 2026 electoral roll, not 2011 Census population, and only the
 * eight Nirmal mandals in the extract carry a profile.
 */
export interface CasteProfile {
  source: string
  rollYear: number
  records: number
  religion: {
    hindu: number
    muslim: number
    christian: number
    other: number
    notStated: number
  }
  social: {
    sc: number
    st: number
    bcHindu: number
    oc: number
    muslim: number
    christian: number
    other: number
  }
  bcGroups: Record<BcGroup, number>
  bcSubcastes: CasteSubcaste[]
}

export interface Village {
  id: string
  name: string
  oldMandal: string
  mandalId: string
  mandalName: string
  acId: string
  acName: string
  pcName: string
  district: string
  areaType: string
  urban: boolean
  population: number
  male: number | null
  female: number | null
  sc: number
  scMale: number | null
  scFemale: number | null
  st: number
  stMale: number | null
  stFemale: number | null
  scSt: number
  casteProfile: CasteProfile | null
  bbox: [number, number, number, number] | null
  labelPoint: [number, number] | null
  polygonIds: string[]
  geometryStatus: VillageGeometryStatus
}

export interface UrbanTown {
  mandalCode: number
  town: string
  assemblyConstituency: string
  district: string
  mandalId: string
  population: number
  sc: number
  scMale: number | null
  scFemale: number | null
  st: number
  stMale: number | null
  stFemale: number | null
  scPct: number | null
  stPct: number | null
  scSt: number
  scStPct: number | null
  wardLevelAvailable: boolean
}

export interface Mandal {
  id: string
  name: string
  censusName: string
  gisName: string
  acId: string
  acName: string
  acIds: string[]
  splitAcNames: string[]
  pcName: string
  district: string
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
  muslim: number | null
  muslimPct: number | null
  muslimAllocation: 'modelled' | null
  urbanTowns: Array<{ name: string; population: number }>
  censusVillageRows: number
  censusAreaTypes: Record<string, number>
  boothElectors: number | null
  boothCount: number
  boothCoverage: 'full' | 'partial' | 'not-supplied'
  electors2023: number | null
  votesPolled2023: number | null
  turnoutPct2023: number | null
  form20: Form20Unit[]
  forestCoverPct: number | null
  riverAreaPct: number | null
  spatialNotes: string
  populationSharePct: number | null
  bbox: [number, number, number, number]
  labelPoint: [number, number]
}

export interface Election2023Result {
  electors: number
  votesPolled: number
  turnoutPct: number
  winner: {
    candidate: string
    party: string
    votes: number
    votePct: number
  }
  runnerUp: {
    candidate: string
    party: string
    votes: number
    votePct: number
  }
  parties: Record<PartyKey, number>
}

export interface Electors2024 {
  pollingStations: number
  male: number
  female: number
  thirdGender: number
  ordinaryElectors: number
  serviceElectors: number
  totalElectors: number
  rollYear: number
}

export interface Constituency {
  id: string
  name: string
  shortName: string
  reservation: string
  parliamentConstituency: string
  district: string
  districts: string[]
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
  muslim: number | null
  muslimPct: number | null
  muslimAllocation: 'modelled' | null
  mandalIds: string[]
  mandalCount: number
  electors2023: number
  votesPolled2023: number
  turnoutPct2023: number
  election2023: Election2023Result
  electors2024: Electors2024
  wholePopulation: number
  portionOfAcPct: number
  wholeElectors2024: Electors2024
  electorsEstimated: boolean
  boothElectors: number | null
  boothCount: number
  boothMandalsCovered: number
  boothCoverage: string
  form20: Form20Unit[]
  forestCoverPct: number | null
  riverAreaPct: number | null
  spatialNotes: string
  populationSharePct: number | null
  deviationFromAveragePct: number
  seatEquivalent: number
  bbox: [number, number, number, number]
  labelPoint: [number, number]
}

export type BoothMandalMatch = 'sheet' | '2018-list' | 'census-village' | 'fuzzy' | 'neighbour' | 'unmatched'

/** One polling station (part) from the polling-station mapping sheet. No electors or votes are supplied. */
export interface Booth {
  id: string
  acId: string
  acNo: string
  partNo: string
  pollingStation: string
  location: string
  mandalId: string | null
  mandalName: string | null
  mandalMatch: BoothMandalMatch
}

export interface District {
  id: string
  name: string
  state: string
  country: string
  parliamentConstituency: string
  censusYear: number
  delimitationAnalysisYear: number
  population: number
  male: number
  female: number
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
  urban: number
  rural: number
  urbanPct: number | null
  ruralPct: number | null
  muslim: number | null
  muslimPct: number | null
  muslimAllocation: 'modelled' | null
  mandalCount: number
  constituencyCount: number
  urbanTownCount: number
  districtCount: number
  districts: string[]
  districtBreakdown?: Array<{
    name: string
    population: number
    male: number
    female: number
    sc: number
    st: number
    urban: number
    rural: number
    mandalCount: number
    acCount: number
    acNames: string[]
    urbanTownCount: number
  }>
  electors2023: number
  votesPolled2023: number
  turnoutPct2023: number
  electors2024: Electors2024
  boothElectors: number | null
  boothCount: number
  boothCoverageMandals: number
  averageAcPopulation: number
  form20Rows: number
  form20CurrentNirmalRows: number
  form20CrossDistrictRows: number
  form20OverlapRows: number
  bbox: [number, number, number, number]
  electorsEstimated: boolean
}

export interface AuditCheck {
  id: string
  label: string
  expected: string | number
  actual: string | number
  difference: number | null
  status: 'pass' | 'warn' | 'fail'
  note: string
}

export interface AuditFlag {
  severity: 'info' | 'warning' | 'fail'
  field: string
  message: string
}

export interface FieldAvailability {
  field: string
  scope: string
  status: 'available' | 'supplemented' | 'supplemented-official' | 'modelled' | 'partial' | 'unavailable'
  source: string
}

export interface AuditSummary {
  checks: number
  pass: number
  warn: number
  fail: number
  flags: number
  form20CrossDistrictRows: number
  form20OverlapRows: number
  boothCoverageMandals: number
  boothRows: number
}

export interface DashboardData {
  meta: {
    title: string
    district: string
    state: string
    country: string
    parliamentConstituency: string
    censusBaseline: number
    delimitationAnalysis: number
    form20Election: string
    form20ShareYears: number[]
    generatedAt: string
    numberLocale: string
    baselineNote: string
    lokSabha: Array<{
      year: number
      pc?: string
      winner: string
      party: string
      votes: number
      runnerUp: string
      runnerUpParty: string
      runnerUpVotes: number
      margin: number
    }>
  }
  district: District
  constituencies: Constituency[]
  mandals: Mandal[]
  villages: Village[]
  form20: Form20Unit[]
  urbanTowns: UrbanTown[]
  booths: Booth[]
  auditSummary: AuditSummary
}

export interface GeoFeature {
  type: 'Feature'
  properties: Record<string, unknown>
  geometry: {
    type: string
    coordinates: unknown
  } | null
}

export interface FeatureCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
  metadata?: Record<string, unknown>
}

export type LayerKey = 'mandals' | 'villages' | 'acBorders' | 'districtBoundary' | 'labels' | 'forests' | 'rivers'

export type LayerVisibility = Record<LayerKey, boolean>

export type BasemapMode = 'light' | 'satellite' | 'google'

export interface FocusTarget {
  kind: 'district' | 'districtArea' | 'ac' | 'mandal' | 'village'
  id?: string
  nonce: number
}

export type DataTabKey = 'crosswalk' | 'booths' | 'audit'

export interface ReconciliationReport {
  generatedAt: string
  project: string
  district: string
  baseline: string
  sourceInventory: Array<Record<string, unknown>>
  totals: Record<string, { value: number; source: string; status: string }>
  counts: Record<string, unknown>
  checks: AuditCheck[]
  flags: AuditFlag[]
  fieldAvailability: FieldAvailability[]
  unmatched: {
    gisMandalFeatures: unknown[]
    censusMandalRows: unknown[]
    form20Rows: Form20Unit[]
    crossDistrictForm20Rows: Form20Unit[]
    overlapForm20Rows: Form20Unit[]
  }
  methodology: Record<string, unknown>
  geometry: Record<string, unknown>
}
