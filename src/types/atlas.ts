export type Locale = 'en'

export type BuildKind = 'build' | 'note'
export type DetailLevel = 'full' | 'partial' | 'brief' | 'note'
export type BuildStatus = 'verified' | 'partial' | 'needs_test' | 'deprecated'
export type BuildCategory =
  | 'popular'
  | 'elemental'
  | 'chaos'
  | 'physical'
  | 'bow'
  | 'spear'
  | 'trigger'
  | 'staff'
  | 'tech'

export type CategoryMatchMode = 'and' | 'or'

export type ProfileKey = 'dmg' | 'surv' | 'clear' | 'boss' | 'budget' | 'novelty'
export type CommunitySortKey = 'liked' | 'commented' | 'broken' | 'fullRequested' | 'improveRequested'
export type SortMode = 'default' | 'total' | 'scaling' | ProfileKey | CommunitySortKey
export type ScalingStatus = 'rated' | 'not_calculable' | 'limited'
export type ScalingBasis = 'est' | 'pob2' | 'live'

export interface BuildScaling {
  value: number | null
  status: ScalingStatus
  basis: ScalingBasis | null
  note: string
}
export type VoteKind = 'like' | 'dislike' | 'broken'
export type ImproveReason =
  | 'weak_damage'
  | 'low_defense'
  | 'slow_clear'
  | 'weak_bossing'
  | 'bad_sustain'
  | 'clunky_rotation'
  | 'too_expensive'
  | 'has_mistake'
  | 'unclear'
  | 'new_twist'

export interface BuildCommunityStats {
  likes: number
  dislikes: number
  broken: number
  comments: number
  guideRequests: number
}

export interface BuildImproveStats {
  buildId: string
  rev: number
  total: number
  weak_damage: number
  low_defense: number
  slow_clear: number
  weak_bossing: number
  bad_sustain: number
  clunky_rotation: number
  too_expensive: number
  has_mistake: number
  unclear: number
  new_twist: number
}
export type DetailFilter = 'all' | 'full' | 'partial' | 'brief' | 'incomplete'
export type GuideTab = 'overview' | 'skills' | 'gear' | 'tree' | 'prog' | 'dont'

export interface BuildProfile {
  dmg: number | null
  surv: number | null
  clear: number | null
  boss: number | null
  budget: number | null
  novelty: number | null
}

export interface ReferenceLink {
  label: string
  url: string
  kind: 'ninja' | 'pob' | 'guide'
}

export interface BuildProvenance {
  source: string
  patchVerified: string
  verifiedInGame: boolean
  updatedAt: string
  updatedBy: string
  pobCodePath?: string | null
  buildFile?: string | null
}

export interface SkillGuideItem {
  name: string
  role: string
  meta: string
  coreGems: string[]
  altGems: string[]
  notes: string
}

export interface GearGuideItem {
  slot: string
  tier: string
  choice: string
  alt: string
  notes: string
}

export interface TreeNodeItem {
  name: string
  distance: string
  note: string
}

export interface TreeStageItem {
  stage: string
  goal: string
  nodes: TreeNodeItem[]
}

export interface ProgressionItem {
  tier: string
  items: string
  result: string
}

export interface DeepGuide {
  skills: SkillGuideItem[]
  gear: GearGuideItem[]
  treeStages: TreeStageItem[]
  progression: ProgressionItem[]
  dontTake: string[]
}

export interface BuildCard {
  schemaVersion: 1
  id: string
  revision?: number
  packId: string
  legacyId?: number | null
  kind: BuildKind
  title: string
  short: string
  classes: string[]
  ascendancies: string[]
  category: BuildCategory
  secondaryCategories?: BuildCategory[]
  round: string
  isNewPatch?: boolean
  status: BuildStatus
  statusNote: string
  tags: string[]
  referenceLinks?: ReferenceLink[]
  primaryIcons: string[]
  keyUniques: string[]
  entities: string[]
  flow: [string, string][]
  mechanics: string[]
  caveats: string[]
  profile: BuildProfile
  scaling?: BuildScaling | null
  provenance: BuildProvenance
  deepGuide: DeepGuide | null
  detailLevel: DetailLevel
  missingSections: string[]
  isImported?: boolean
}

export interface BuildPack {
  schemaVersion: 1
  id: string
  title: string
  description?: string
  patch?: string
  league?: string
  updatedAt?: string
  buildCount?: number
  builds: BuildCard[]
  isImported?: boolean
}

export interface ClassMeta {
  name: string
  baseStr: number
  baseDex: number
  baseInt: number
  startNodeId: number
  ascendancies: string[]
  treeVersion: string
}

export interface EntityEntry {
  name: string
  kind: string
  slot: string
  sub: string
  implicits: string[]
  lines: string[]
  dds: string
  url: string
  isLive: boolean
  overrideReason?: string
  validForPatch?: string
}

export interface PriceItem {
  ex: number | null
  div: number | null
  priceKind: 'exact' | 'floor_random' | 'missing'
  date: string
  priceSource?: 'poe2scout' | 'price_book' | 'missing'
}

export interface PricesData {
  league: string
  exPerDiv: number
  snapshotDate: string
  bookDate?: string
  source: string
  items: Record<string, PriceItem>
}

export interface ManifestData {
  schemaVersion: number
  dbTreeVersion: string
  generatedAt: string
  defaultLocale: Locale
  packCount: number
  totalCards: number
  buildCount: number
  fullCount: number
  partialCount: number
  briefCount: number
  entityCount: number
  ddsCount: number
}
