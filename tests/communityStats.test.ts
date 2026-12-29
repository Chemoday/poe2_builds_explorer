import { describe, expect, it } from 'vitest'
import {
  applyCommentDelta,
  applyGuideRequestDelta,
  applyVoteDelta,
  emptyCommunityStats,
  normalizeCommunityStats,
} from '../src/utils/communityStats'
import { formatScoreLabel, sortBuilds } from '../src/utils/scoring'
import type { BuildCard } from '../src/types/atlas'

function makeCard(id: string, kind: 'build' | 'note' = 'build'): BuildCard {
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
})
