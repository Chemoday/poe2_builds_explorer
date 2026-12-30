import { describe, expect, it } from 'vitest'
import { filterPacksByQuery, groupPacksSorted } from '../src/utils/packSearch'
import type { BuildPack } from '../src/types/atlas'

function makePack(id: string, title: string, description = ''): BuildPack {
  return {
    schemaVersion: 1,
    id,
    title,
    description,
    patch: '1.0.0-1.0.1',
    league: 'Conquerors of Wraeclast',
    updatedAt: '2026-12-30',
    builds: [],
  }
}

describe('packSearch helpers', () => {
  const packs = [
    makePack('witch-builds', 'Witch Atlas (Infernalist, Blood Mage)', 'Chaos and minions'),
    makePack('theme-thorns', 'Thorns, Block & Retaliation', 'Active thorns hits'),
    makePack('druid-builds', 'Druid Atlas (Shaman & Oracle)', 'Shapeshift and storms'),
    makePack('theme-ammo-juggler', 'Ammo Juggler: One Bolt Loads the Next', 'Crossbow swaps'),
  ]

  it('filters packs by title, id, and description case-insensitively', () => {
    expect(filterPacksByQuery(packs, '').length).toBe(4)
    expect(filterPacksByQuery(packs, 'thorns').map((p) => p.id)).toEqual(['theme-thorns'])
    expect(filterPacksByQuery(packs, 'crossbow').map((p) => p.id)).toEqual(['theme-ammo-juggler'])
    expect(filterPacksByQuery(packs, 'druid-builds').map((p) => p.id)).toEqual(['druid-builds'])
    expect(filterPacksByQuery(packs, 'nonexistent')).toEqual([])
  })

  it('splits into Classes and Topics sorted alphabetically by title', () => {
    const grouped = groupPacksSorted(packs)
    expect(grouped.classes.map((p) => p.id)).toEqual(['druid-builds', 'witch-builds'])
    expect(grouped.topics.map((p) => p.id)).toEqual(['theme-ammo-juggler', 'theme-thorns'])
  })
})
