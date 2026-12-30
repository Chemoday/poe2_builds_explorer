import { describe, expect, it } from 'vitest'
import {
  applyCommentDelta,
  applyGuideRequestDelta,
  applyImproveDelta,
  applyVoteDelta,
  currentImproveStatsOf,
  emptyCommunityStats,
  emptyImproveStats,
  improveDocId,
  improveUserDocId,
  isPermissionDeniedError,
  normalizeBuildRevision,
  normalizeCommunityStats,
  normalizeImproveStats,
} from '../src/utils/communityStats'
import { formatScoreLabel, sortBuilds } from '../src/utils/scoring'
import type { BuildCard, BuildImproveStats } from '../src/types/atlas'

function makeCard(
  id: string,
  kind: 'build' | 'note' = 'build',
  overrides: Partial<BuildCard> = {},
): BuildCard {
  return {
    schemaVersion: 1,
    id,
    packId: 'p',
    kind,
    title: id,
    short: '',
    classes: ['Witch'],
    ascendancies: [],
    category: 'elemental',
    round: 'R1',
    status: 'needs_test',
    statusNote: '',
    tags: [],
    primaryIcons: [],
    keyUniques: [],
    entities: [],
    flow: [],
    mechanics: [],
    caveats: [],
    profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
    provenance: { source: 't', patchVerified: '1.0.1', verifiedInGame: false, updatedAt: '2026-12-29', updatedBy: 't' },
    deepGuide: null,
    detailLevel: kind === 'note' ? 'note' : 'brief',
    missingSections: [],
    ...overrides,
  }
}

describe('community reactions and sorting', () => {
  it('applies vote toggles, switches, and comment deltas cleanly without going negative', () => {
    let s = emptyCommunityStats()
    s = applyVoteDelta(s, null, 'like')
    expect(s).toEqual({ likes: 1, dislikes: 0, broken: 0, comments: 0, guideRequests: 0 })

    s = applyVoteDelta(s, 'like', 'broken')
    expect(s).toEqual({ likes: 0, dislikes: 0, broken: 1, comments: 0, guideRequests: 0 })

    s = applyVoteDelta(s, 'broken', null)
    expect(s).toEqual({ likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 0 })

    s = applyVoteDelta(s, 'dislike', 'like')
    expect(s).toEqual({ likes: 1, dislikes: 0, broken: 0, comments: 0, guideRequests: 0 })

    s = applyCommentDelta(s, 1)
    s = applyCommentDelta(s, 1)
    s = applyCommentDelta(s, -1)
    expect(s.comments).toBe(1)
    expect(applyCommentDelta(emptyCommunityStats(), -1).comments).toBe(0)

    s = applyGuideRequestDelta(s, 1)
    s = applyGuideRequestDelta(s, 1)
    s = applyGuideRequestDelta(s, -1)
    expect(s.guideRequests).toBe(1)
    expect(applyGuideRequestDelta(emptyCommunityStats(), -1).guideRequests).toBe(0)

    expect(normalizeCommunityStats({ likes: 2.9, dislikes: -5, broken: 'bad', comments: 4 })).toEqual({
      likes: 2,
      dislikes: 0,
      broken: 0,
      comments: 4,
      guideRequests: 0,
    })
    expect(normalizeCommunityStats({ likes: 1, dislikes: 0, broken: 0, comments: 0, guideRequests: 3.7 }).guideRequests).toBe(3)
  })

  it('sorts builds and notes by liked, commented, and broken counts with dislike tie-breaker', () => {
    const a = makeCard('a')
    const b = makeCard('b')
    const c = makeCard('c')
    const t = makeCard('t', 'note')
    const stats = {
      a: { likes: 5, dislikes: 3, broken: 0, comments: 1, guideRequests: 0 },
      b: { likes: 5, dislikes: 1, broken: 0, comments: 4, guideRequests: 2 },
      c: { likes: 1, dislikes: 0, broken: 3, comments: 0, guideRequests: 1 },
      t: { likes: 2, dislikes: 0, broken: 5, comments: 2, guideRequests: 0 },
    }

    expect(sortBuilds([a, b, c, t], 'liked', stats).map((x) => x.id)).toEqual(['b', 'a', 't', 'c'])
    expect(sortBuilds([a, b, c, t], 'commented', stats).map((x) => x.id)).toEqual(['b', 't', 'a', 'c'])
    expect(sortBuilds([a, b, c, t], 'broken', stats).map((x) => x.id)).toEqual(['t', 'c', 'a', 'b'])

    expect(formatScoreLabel(b, 'liked', stats)).toBe('▲ 5')
    expect(formatScoreLabel(b, 'commented', stats)).toBe('💬 4')
    expect(formatScoreLabel(t, 'broken', stats)).toBe('⚠ 5')
  })

  it('handles revision-scoped improve deltas, switching, cancellation, and normalization', () => {
    expect(normalizeBuildRevision(undefined)).toBe(1)
    expect(normalizeBuildRevision(0)).toBe(1)
    expect(normalizeBuildRevision(-2)).toBe(1)
    expect(normalizeBuildRevision(1.5)).toBe(1)
    expect(normalizeBuildRevision(1000)).toBe(1)
    expect(normalizeBuildRevision(2)).toBe(2)

    expect(improveDocId('alpha', undefined as unknown as number)).toBe('alpha__r1')
    expect(improveDocId('alpha', 2)).toBe('alpha__r2')
    expect(improveUserDocId('uid1', 3)).toBe('uid1__r3')

    let st = emptyImproveStats('alpha', 1)
    st = applyImproveDelta(st, null, 'weak_damage')
    expect(st.total).toBe(1)
    expect(st.weak_damage).toBe(1)

    // Switching to new reason keys keeps total accurate
    st = applyImproveDelta(st, 'weak_damage', 'low_defense')
    expect(st.total).toBe(1)
    expect(st.weak_damage).toBe(0)
    expect(st.low_defense).toBe(1)

    // Switching reason keeps total at 1 and moves count cleanly
    st = applyImproveDelta(st, 'low_defense', 'unclear')
    expect(st.total).toBe(1)
    expect(st.low_defense).toBe(0)
    expect(st.unclear).toBe(1)

    // Same reason is idempotent
    st = applyImproveDelta(st, 'unclear', 'unclear')
    expect(st.total).toBe(1)

    // Add second request then cancel both without going negative
    st = applyImproveDelta(st, null, 'has_mistake')
    expect(st.total).toBe(2)
    st = applyImproveDelta(st, 'unclear', null)
    expect(st.total).toBe(1)
    expect(st.unclear).toBe(0)
    st = applyImproveDelta(st, 'has_mistake', null)
    expect(st.total).toBe(0)
    expect(st.too_expensive).toBe(0)
    st = applyImproveDelta(st, 'slow_clear', null)
    expect(st.total).toBe(0)
    expect(st.slow_clear).toBe(0)

    const norm = normalizeImproveStats(
      { weak_damage: 2.8, low_defense: 1, slow_clear: 2, unclear: -1, has_mistake: 1, total: 99 },
      'x',
      3,
    )
    expect(norm).toEqual({
      buildId: 'x',
      rev: 3,
      total: 6,
      weak_damage: 2,
      low_defense: 1,
      slow_clear: 2,
      weak_bossing: 0,
      bad_sustain: 0,
      clunky_rotation: 0,
      too_expensive: 0,
      has_mistake: 1,
      unclear: 0,
      new_twist: 0,
    })

    // Revision bump resets displayed counts to 0 while old revision stays preserved
    const map: Record<string, BuildImproveStats> = {
      alpha__r1: normalizeImproveStats({ unclear: 4, has_mistake: 1 }, 'alpha', 1),
    }
    expect(currentImproveStatsOf(map, makeCard('alpha', 'build', { revision: 1 })).total).toBe(5)
    expect(currentImproveStatsOf(map, makeCard('alpha', 'build', { revision: 2 })).total).toBe(0)
    expect(map.alpha__r1.total).toBe(5)

    // Graceful permission-denied detection before updated firestore.rules are published
    expect(isPermissionDeniedError({ code: 'permission-denied' })).toBe(true)
    expect(isPermissionDeniedError(new Error('Missing or insufficient permissions.'))).toBe(true)
    expect(isPermissionDeniedError(new Error('network timeout'))).toBe(false)
  })

  it('sorts fullRequested and improveRequested accurately with default tie-break and excludes finished/deprecated cards', () => {
    const brief1 = makeCard('b1', 'build', { detailLevel: 'brief', revision: 1 })
    const partial2 = makeCard('p2', 'build', { detailLevel: 'partial', revision: 2 })
    const fullCard = makeCard('f1', 'build', { detailLevel: 'full', revision: 1 })
    const depCard = makeCard('d1', 'build', { detailLevel: 'brief', status: 'deprecated', revision: 1 })
    const noteCard = makeCard('n1', 'note')

    const cStats = {
      b1: { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 2 },
      p2: { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 5 },
      f1: { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 9 },
      d1: { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 2 },
      n1: { likes: 0, dislikes: 0, broken: 0, comments: 0, guideRequests: 4 },
    }
    const iStats: Record<string, BuildImproveStats> = {
      // Old r1 votes on p2 must NOT count now that p2 is revision 2
      p2__r1: normalizeImproveStats({ weak_damage: 10 }, 'p2', 1),
      p2__r2: normalizeImproveStats({ new_twist: 1 }, 'p2', 2),
      b1__r1: normalizeImproveStats({ unclear: 3 }, 'b1', 1),
      f1__r1: normalizeImproveStats({ has_mistake: 2 }, 'f1', 1),
      d1__r1: normalizeImproveStats({ has_mistake: 99 }, 'd1', 1),
    }

    // fullRequested: full & note cards pushed to bottom, tie-break preserves input order (b1 before d1)
    expect(sortBuilds([fullCard, brief1, noteCard, partial2, depCard], 'fullRequested', cStats, iStats).map((x) => x.id)).toEqual([
      'p2',
      'b1',
      'd1',
      'f1',
      'n1',
    ])
    expect(formatScoreLabel(fullCard, 'fullRequested', cStats, iStats)).toBe('✓')
    expect(formatScoreLabel(partial2, 'fullRequested', cStats, iStats)).toBe('▤ 5')

    // improveRequested: uses current revision only (p2=1, not 10!), full included, deprecated & note pushed to bottom
    expect(sortBuilds([depCard, partial2, noteCard, brief1, fullCard], 'improveRequested', cStats, iStats).map((x) => x.id)).toEqual([
      'b1',
      'f1',
      'p2',
      'd1',
      'n1',
    ])
    expect(formatScoreLabel(partial2, 'improveRequested', cStats, iStats)).toBe('↻ 1')
    expect(formatScoreLabel(fullCard, 'improveRequested', cStats, iStats)).toBe('↻ 2')
    expect(formatScoreLabel(depCard, 'improveRequested', cStats, iStats)).toBe('—')
  })
})
