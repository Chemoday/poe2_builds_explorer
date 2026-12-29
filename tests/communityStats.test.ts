import { describe, expect, it } from 'vitest'
import {
  applyCommentDelta,
  applyVoteDelta,
  emptyCommunityStats,
  normalizeCommunityStats,
} from '../src/utils/communityStats'
import { formatScoreLabel, sortBuilds } from '../src/utils/scoring'
import type { BuildCard } from '../src/types/atlas'

function makeCard(id: string, kind: 'build' | 'trap' = 'build'): BuildCard {
  return {
    schemaVersion: 1,
    id,
    packId: 'p',
    kind,
    title: id,
    short: '',
    classes: ['Witch'],
    ascendancies: [],
    category: kind === 'trap' ? 'trap' : 'elemental',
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
    detailLevel: kind === 'trap' ? 'trap' : 'brief',
    missingSections: [],
  }
}

describe('community reactions and sorting', () => {
  it('applies vote toggles, switches, and comment deltas cleanly without going negative', () => {
    let s = emptyCommunityStats()
    s = applyVoteDelta(s, null, 'like')
    expect(s).toEqual({ likes: 1, dislikes: 0, broken: 0, comments: 0 })

    s = applyVoteDelta(s, 'like', 'broken')
    expect(s).toEqual({ likes: 0, dislikes: 0, broken: 1, comments: 0 })

    s = applyVoteDelta(s, 'broken', null)
    expect(s).toEqual({ likes: 0, dislikes: 0, broken: 0, comments: 0 })

    s = applyVoteDelta(s, 'dislike', 'like')
    expect(s).toEqual({ likes: 1, dislikes: 0, broken: 0, comments: 0 })

    s = applyCommentDelta(s, 1)
    s = applyCommentDelta(s, 1)
    s = applyCommentDelta(s, -1)
    expect(s.comments).toBe(1)
    expect(applyCommentDelta(emptyCommunityStats(), -1).comments).toBe(0)

    expect(normalizeCommunityStats({ likes: 2.9, dislikes: -5, broken: 'bad', comments: 4 })).toEqual({
      likes: 2,
      dislikes: 0,
      broken: 0,
      comments: 4,
    })
  })

  it('sorts builds and traps by liked, commented, and broken counts with dislike tie-breaker', () => {
    const a = makeCard('a')
    const b = makeCard('b')
    const c = makeCard('c')
    const t = makeCard('t', 'trap')
    const stats = {
      a: { likes: 5, dislikes: 3, broken: 0, comments: 1 },
      b: { likes: 5, dislikes: 1, broken: 0, comments: 4 },
      c: { likes: 1, dislikes: 0, broken: 3, comments: 0 },
      t: { likes: 2, dislikes: 0, broken: 5, comments: 2 },
    }

    expect(sortBuilds([a, b, c, t], 'liked', stats).map((x) => x.id)).toEqual(['b', 'a', 't', 'c'])
    expect(sortBuilds([a, b, c, t], 'commented', stats).map((x) => x.id)).toEqual(['b', 't', 'a', 'c'])
    expect(sortBuilds([a, b, c, t], 'broken', stats).map((x) => x.id)).toEqual(['t', 'c', 'a', 'b'])

    expect(formatScoreLabel(b, 'liked', stats)).toBe('▲ 5')
    expect(formatScoreLabel(b, 'commented', stats)).toBe('💬 4')
    expect(formatScoreLabel(t, 'broken', stats)).toBe('⚠ 5')
  })
})
