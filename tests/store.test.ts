import { describe, expect, it } from 'vitest'
import { computeDetail, formatScoreLabel, scoreOf, sortBuilds } from '../src/utils/scoring'
import { validateImportedPack, safeHttpsUrl } from '../src/utils/security'
import type { BuildCard } from '../src/types/atlas'

function makeCard(overrides: Partial<BuildCard>): BuildCard {
  return {
    schemaVersion: 1,
    id: 'test-card',
    packId: 'test-pack',
    kind: 'build',
    title: 'Test',
    short: 'Short',
    classes: ['Sorceress'],
    ascendancies: ['Stormweaver'],
    category: 'elemental',
    round: 'R1',
    status: 'verified',
    statusNote: '',
    tags: [],
    primaryIcons: [],
    keyUniques: [],
    entities: [],
    flow: [],
    mechanics: [],
    caveats: [],
    profile: { dmg: 3, surv: 3, clear: null, boss: 5, budget: null, novelty: 4 },
    provenance: {
      source: 'test',
      patchVerified: '1.0.1',
      verifiedInGame: false,
      updatedAt: '2026-12-27',
      updatedBy: 'vitest',
    },
    deepGuide: null,
    detailLevel: 'brief',
    missingSections: [],
    ...overrides,
  }
}

describe('scoring and detailLevel', () => {
  it('computes brief, partial, full, and note accurately', () => {
    expect(computeDetail(makeCard({ kind: 'note' })).detailLevel).toBe('note')
    const brief = computeDetail(makeCard({ deepGuide: null }))
    expect(brief.detailLevel).toBe('brief')
    expect(brief.missingSections).toHaveLength(5)

    const partial = computeDetail(
      makeCard({
        deepGuide: {
          skills: [{ name: 'Arc', role: 'MAIN', meta: '', coreGems: [], altGems: [], notes: '' }],
          gear: [],
          treeStages: [],
          progression: [],
          dontTake: [],
        },
      }),
    )
    expect(partial.detailLevel).toBe('partial')
    expect(partial.missingSections).toEqual(['gear', 'treeStages', 'progression', 'dontTake'])

    const full = computeDetail(
      makeCard({
        deepGuide: {
          skills: [{ name: 'Arc', role: 'MAIN', meta: '', coreGems: [], altGems: [], notes: '' }],
          gear: [{ slot: 'Wand', tier: 'CORE', choice: 'Rare', alt: '', notes: '' }],
          treeStages: [{ stage: 'S1', goal: '', nodes: [] }],
          progression: [{ tier: 'T1', items: 'x', result: 'y' }],
          dontTake: ['Nope'],
        },
      }),
    )
    expect(full.detailLevel).toBe('full')
    expect(full.missingSections).toEqual([])
  })

  it('averages non-null profile scores and pushes notes last', () => {
    const a = makeCard({ id: 'a', profile: { dmg: 5, surv: 5, clear: 5, boss: 5, budget: 5, novelty: 5 } })
    const b = makeCard({ id: 'b', profile: { dmg: 5, surv: 4, clear: null, boss: 5, budget: null, novelty: 5 } })
    const c = makeCard({ id: 'c', profile: { dmg: 2, surv: 2, clear: 2, boss: 2, budget: 5, novelty: 2 } })
    const note = makeCard({ id: 't', kind: 'note' })

    expect(scoreOf(b, 'total')).toBeCloseTo(4.75, 4)
    expect(scoreOf(note, 'boss')).toBeNull()
    expect(sortBuilds([note, c, b, a], 'boss').map((x) => x.id)).toEqual(['a', 'b', 'c', 't'])
    expect(sortBuilds([note, a, b, c], 'budget').map((x) => x.id)).toEqual(['a', 'c', 'b', 't'])
  })

  it('validates imported packs and blocks unsafe URLs', () => {
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpsUrl('https://poe2db.tw/us/Ice_Nova')).toBe('https://poe2db.tw/us/Ice_Nova')

    const res = validateImportedPack({
      id: 'my-witch',
      title: 'Witch Test',
      classes: ['Witch'],
      category: 'chaos',
      profile: { dmg: 5, boss: 4 },
    })
    expect(res.error).toBeNull()
    expect(res.pack?.builds[0].detailLevel).toBe('brief')
    expect(res.pack?.builds[0].profile.clear).toBeNull()

    const old = validateImportedPack({
      id: 'old-pack',
      title: 'Old export',
      builds: [
        { id: 'old-trap', title: 'Trap', classes: ['Witch'], kind: 'trap', category: 'trap' },
        { id: 'old-build', title: 'Build', classes: ['Witch'], kind: 'build', category: 'chaos' },
      ],
    })
    expect(old.pack?.builds.map((b) => b.id)).toEqual(['old-build'])
    expect(validateImportedPack({ id: 'x', title: 'T', classes: ['Witch'], kind: 'trap' }).pack).toBeNull()

    const bad = validateImportedPack({ id: 'BAD ID', title: 'X', classes: ['FakeClass'] })
    expect(bad.pack).toBeNull()
    expect(bad.error).toBeTruthy()
  })

  it('keeps optional scaling out of total average and sorts rated scaling first', () => {
    const high = makeCard({
      id: 's-high',
      profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
      scaling: { value: 5, status: 'rated', basis: 'est', note: 'Open rare slots' },
    })
    const low = makeCard({
      id: 's-low',
      profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
      scaling: { value: 2, status: 'rated', basis: 'pob2', note: 'Locked uniques' },
    })
    const limited = makeCard({
      id: 's-lim',
      profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
      scaling: { value: null, status: 'limited', basis: null, note: 'Weapon slot is locked to Nebuloch.' },
    })
    const na = makeCard({
      id: 's-na',
      profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
      scaling: { value: null, status: 'not_calculable', basis: 'est', note: 'PoB2 ignores trigger overlap' },
    })
    const unset = makeCard({
      id: 's-unset',
      profile: { dmg: 3, surv: 3, clear: 3, boss: 3, budget: 3, novelty: 3 },
    })

    expect(scoreOf(high, 'total')).toBe(3)
    expect(scoreOf(high, 'scaling')).toBe(5)
    expect(scoreOf(limited, 'scaling')).toBeNull()
    expect(scoreOf(na, 'scaling')).toBeNull()
    expect(scoreOf(unset, 'scaling')).toBeNull()
    expect(formatScoreLabel(limited, 'scaling')).toBe('—')
    expect(formatScoreLabel(na, 'scaling')).toBe('N/A')
    expect(formatScoreLabel(unset, 'scaling')).toBe('—')
    expect(formatScoreLabel(high, 'scaling')).toBe('5/5')
    expect(sortBuilds([unset, limited, na, low, high], 'scaling').map((x) => x.id)).toEqual([
      's-high',
      's-low',
      's-unset',
      's-lim',
      's-na',
    ])
  })
})
