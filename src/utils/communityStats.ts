import type {
  BuildCard,
  BuildCommunityStats,
  BuildImproveStats,
  CommunitySortKey,
  ImproveReason,
  SortMode,
  VoteKind,
} from '../types/atlas'

export const VOTE_KINDS: VoteKind[] = ['like', 'dislike', 'broken']
export const IMPROVE_REASONS: ImproveReason[] = [
  'weak_damage',
  'low_defense',
  'slow_clear',
  'weak_bossing',
  'bad_sustain',
  'clunky_rotation',
  'too_expensive',
  'has_mistake',
  'unclear',
  'new_twist',
]

export function normalizeBuildRevision(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1 || n > 999) return 1
  return n
}

export function improveDocId(buildId: string, rev: number): string {
  return `${buildId}__r${normalizeBuildRevision(rev)}`
}

export function improveUserDocId(uid: string, rev: number): string {
  return `${uid}__r${normalizeBuildRevision(rev)}`
}

export function emptyCommunityStats(): BuildCommunityStats {
  return { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 0 }
}

export function emptyImproveStats(buildId: string, rev: number): BuildImproveStats {
  return {
    buildId,
    rev: normalizeBuildRevision(rev),
    total: 0,
    weak_damage: 0,
    low_defense: 0,
    slow_clear: 0,
    weak_bossing: 0,
    bad_sustain: 0,
    clunky_rotation: 0,
    too_expensive: 0,
    has_mistake: 0,
    unclear: 0,
    new_twist: 0,
  }
}

export function isValidVoteKind(value: unknown): value is VoteKind {
  return typeof value === 'string' && (VOTE_KINDS as string[]).includes(value)
}

export function isValidImproveReason(value: unknown): value is ImproveReason {
  return typeof value === 'string' && (IMPROVE_REASONS as string[]).includes(value)
}

export function isCommunitySortMode(mode: SortMode): mode is CommunitySortKey {
  return (
    mode === 'liked' ||
    mode === 'commented' ||
    mode === 'broken' ||
    mode === 'fullRequested' ||
    mode === 'improveRequested'
  )
}

function nonNegInt(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function normalizeCommunityStats(raw: unknown): BuildCommunityStats {
  if (!raw || typeof raw !== 'object') return emptyCommunityStats()
  const obj = raw as Record<string, unknown>
  return {
    likes: nonNegInt(obj.likes),
    dislikes: nonNegInt(obj.dislikes),
    broken: nonNegInt(obj.broken),
    comments: nonNegInt(obj.comments),
    guideRequests: nonNegInt(obj.guideRequests),
  }
}

export function normalizeImproveStats(
  raw: unknown,
  fallbackBuildId = '',
  fallbackRev = 1,
): BuildImproveStats {
  const base = emptyImproveStats(fallbackBuildId, fallbackRev)
  if (!raw || typeof raw !== 'object') return base
  const obj = raw as Record<string, unknown>
  const weak_damage = nonNegInt(obj.weak_damage)
  const low_defense = nonNegInt(obj.low_defense)
  const slow_clear = nonNegInt(obj.slow_clear)
  const weak_bossing = nonNegInt(obj.weak_bossing)
  const bad_sustain = nonNegInt(obj.bad_sustain)
  const clunky_rotation = nonNegInt(obj.clunky_rotation)
  const too_expensive = nonNegInt(obj.too_expensive)
  const has_mistake = nonNegInt(obj.has_mistake)
  const unclear = nonNegInt(obj.unclear)
  const new_twist = nonNegInt(obj.new_twist)
  const total =
    weak_damage +
    low_defense +
    slow_clear +
    weak_bossing +
    bad_sustain +
    clunky_rotation +
    too_expensive +
    has_mistake +
    unclear +
    new_twist
  return {
    buildId: typeof obj.buildId === 'string' && obj.buildId ? obj.buildId : base.buildId,
    rev: normalizeBuildRevision(obj.rev ?? base.rev),
    total,
    weak_damage,
    low_defense,
    slow_clear,
    weak_bossing,
    bad_sustain,
    clunky_rotation,
    too_expensive,
    has_mistake,
    unclear,
    new_twist,
  }
}

export function applyImproveDelta(
  prev: BuildImproveStats,
  oldReason: ImproveReason | null,
  newReason: ImproveReason | null,
): BuildImproveStats {
  const next: BuildImproveStats = { ...prev }
  if (oldReason === newReason) return next
  if (oldReason) next[oldReason] = Math.max(0, next[oldReason] - 1)
  if (newReason) next[newReason] += 1
  next.total = IMPROVE_REASONS.reduce((sum, key) => sum + next[key], 0)
  return next
}

export function currentImproveStatsOf(
  improveStatsMap: Record<string, BuildImproveStats> | undefined,
  card: Pick<BuildCard, 'id' | 'revision'>,
): BuildImproveStats {
  const rev = normalizeBuildRevision(card.revision)
  const key = improveDocId(card.id, rev)
  return improveStatsMap?.[key] ?? emptyImproveStats(card.id, rev)
}

export function applyVoteDelta(
  prev: BuildCommunityStats,
  oldVote: VoteKind | null,
  newVote: VoteKind | null,
): BuildCommunityStats {
  const next = { ...prev }
  if (oldVote === newVote) return next
  if (oldVote === 'like') next.likes = Math.max(0, next.likes - 1)
  else if (oldVote === 'dislike') next.dislikes = Math.max(0, next.dislikes - 1)
  else if (oldVote === 'broken') next.broken = Math.max(0, next.broken - 1)

  if (newVote === 'like') next.likes += 1
  else if (newVote === 'dislike') next.dislikes += 1
  else if (newVote === 'broken') next.broken += 1
  return next
}

export function applyCommentDelta(prev: BuildCommunityStats, delta: 1 | -1): BuildCommunityStats {
  return {
    ...prev,
    comments: Math.max(0, prev.comments + delta),
  }
}

export function applyGuideRequestDelta(prev: BuildCommunityStats, delta: 1 | -1): BuildCommunityStats {
  return {
    ...prev,
    guideRequests: Math.max(0, prev.guideRequests + delta),
  }
}

export function communityValueOf(
  statsMap: Record<string, BuildCommunityStats> | undefined,
  buildId: string,
  mode: Exclude<CommunitySortKey, 'improveRequested'>,
): number {
  const st = statsMap?.[buildId]
  if (!st) return 0
  if (mode === 'liked') return st.likes
  if (mode === 'commented') return st.comments
  if (mode === 'fullRequested') return st.guideRequests
  return st.broken
}

export function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: unknown; message?: unknown }
  const code = typeof e.code === 'string' ? e.code.toLowerCase() : ''
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : ''
  return code.includes('permission-denied') || msg.includes('missing or insufficient permissions')
}
