import type { BuildCommunityStats, CommunitySortKey, SortMode, VoteKind } from '../types/atlas'

export const VOTE_KINDS: VoteKind[] = ['like', 'dislike', 'broken']

export function emptyCommunityStats(): BuildCommunityStats {
  return { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 0 }
}

export function isValidVoteKind(value: unknown): value is VoteKind {
  return typeof value === 'string' && (VOTE_KINDS as string[]).includes(value)
}

export function isCommunitySortMode(mode: SortMode): mode is CommunitySortKey {
  return mode === 'liked' || mode === 'commented' || mode === 'broken'
}

export function normalizeCommunityStats(raw: unknown): BuildCommunityStats {
  if (!raw || typeof raw !== 'object') return emptyCommunityStats()
  const obj = raw as Record<string, unknown>
  const nonNegInt = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  }
  return {
    likes: nonNegInt(obj.likes),
    dislikes: nonNegInt(obj.dislikes),
    broken: nonNegInt(obj.broken),
    comments: nonNegInt(obj.comments),
    guideRequests: nonNegInt(obj.guideRequests),
  }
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
  mode: CommunitySortKey,
): number {
  const st = statsMap?.[buildId]
  if (!st) return 0
  if (mode === 'liked') return st.likes
  if (mode === 'commented') return st.comments
  return st.broken
}
