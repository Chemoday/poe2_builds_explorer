import type { BuildCard, BuildCommunityStats, DetailLevel, ProfileKey, SortMode } from '../types/atlas'
import { communityValueOf, isCommunitySortMode } from './communityStats'

export const DG_SECTIONS = ['skills', 'gear', 'treeStages', 'progression', 'dontTake'] as const
export const PROFILE_KEYS: ProfileKey[] = ['dmg', 'surv', 'clear', 'boss', 'budget', 'novelty']

export function computeDetail(card: Pick<BuildCard, 'kind' | 'deepGuide'>): {
  detailLevel: DetailLevel
  missingSections: string[]
} {
  if (card.kind === 'trap') return { detailLevel: 'trap', missingSections: [] }
  if (card.kind === 'note') return { detailLevel: 'note', missingSections: [] }
  const dg = card.deepGuide
  if (!dg || typeof dg !== 'object') {
    return { detailLevel: 'brief', missingSections: [...DG_SECTIONS] }
  }
  const missing = DG_SECTIONS.filter((sec) => !Array.isArray(dg[sec]) || dg[sec].length === 0)
  if (missing.length === 0) return { detailLevel: 'full', missingSections: [] }
  if (missing.length === DG_SECTIONS.length) return { detailLevel: 'brief', missingSections: missing }
  return { detailLevel: 'partial', missingSections: missing }
}

export function scoreOf(card: Pick<BuildCard, 'kind' | 'profile'>, mode: SortMode): number | null {
  if (card.kind !== 'build' || mode === 'default' || isCommunitySortMode(mode)) return null
  const p = card.profile
  if (!p) return null
  if (mode === 'total') {
    const vals = PROFILE_KEYS.map((k) => p[k]).filter((v): v is number => typeof v === 'number')
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
  }
  const v = p[mode]
  return typeof v === 'number' ? v : null
}

export function scoreAxisCount(card: Pick<BuildCard, 'kind' | 'profile'>): number {
  if (card.kind !== 'build' || !card.profile) return 0
  return PROFILE_KEYS.filter((k) => typeof card.profile[k] === 'number').length
}

export function formatScoreLabel(
  card: Pick<BuildCard, 'id' | 'kind' | 'profile'>,
  mode: SortMode,
  statsMap?: Record<string, BuildCommunityStats>,
): string {
  if (mode === 'default') return ''
  if (isCommunitySortMode(mode)) {
    const n = communityValueOf(statsMap, card.id, mode)
    if (mode === 'liked') return `▲ ${n}`
    if (mode === 'commented') return `💬 ${n}`
    return `⚠ ${n}`
  }
  const v = scoreOf(card, mode)
  if (v === null) return '—'
  if (mode === 'total') {
    const n = scoreAxisCount(card)
    return n < PROFILE_KEYS.length ? `★ ${v.toFixed(1)} (${n}/${PROFILE_KEYS.length})` : `★ ${v.toFixed(1)}`
  }
  return `${v}/5`
}

export function sortBuilds(
  list: BuildCard[],
  mode: SortMode,
  statsMap?: Record<string, BuildCommunityStats>,
): BuildCard[] {
  if (mode === 'default') return list
  const idx = new Map(list.map((b, i) => [b.id, i]))
  if (isCommunitySortMode(mode)) {
    return [...list].sort((a, b) => {
      const va = communityValueOf(statsMap, a.id, mode)
      const vb = communityValueOf(statsMap, b.id, mode)
      if (vb !== va) return vb - va
      if (mode === 'liked') {
        const da = statsMap?.[a.id]?.dislikes ?? 0
        const db = statsMap?.[b.id]?.dislikes ?? 0
        if (da !== db) return da - db
      }
      const ta = scoreOf(a, 'total') ?? -1
      const tb = scoreOf(b, 'total') ?? -1
      if (tb !== ta) return tb - ta
      return (idx.get(a.id) ?? 0) - (idx.get(b.id) ?? 0)
    })
  }
  return [...list].sort((a, b) => {
    const aNon = a.kind === 'build' ? 0 : 1
    const bNon = b.kind === 'build' ? 0 : 1
    if (aNon !== bNon) return aNon - bNon
    const sa = scoreOf(a, mode) ?? -1
    const sb = scoreOf(b, mode) ?? -1
    if (sb !== sa) return sb - sa
    const ta = scoreOf(a, 'total') ?? -1
    const tb = scoreOf(b, 'total') ?? -1
    if (tb !== ta) return tb - ta
    return (idx.get(a.id) ?? 0) - (idx.get(b.id) ?? 0)
  })
}
