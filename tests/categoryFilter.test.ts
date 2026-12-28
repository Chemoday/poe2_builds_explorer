import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  cardCategories,
  matchesCategories,
  parseCategoryHash,
  serializeCategoryHash,
  toggleCategorySelection,
} from '../src/utils/categoryFilter'
import { validateImportedPack } from '../src/utils/security'
import type { BuildPack } from '../src/types/atlas'

const DATA = path.resolve(__dirname, '../public/data')

describe('multi-category filtering', () => {
  it('combines primary and secondary categories and matches in AND / OR modes', () => {
    const bowEle = { category: 'bow' as const, secondaryCategories: ['elemental' as const, 'physical' as const] }
    const bowChaos = { category: 'bow' as const, secondaryCategories: ['chaos' as const] }
    const pureEle = { category: 'elemental' as const }

    expect(cardCategories(bowEle)).toEqual(['bow', 'elemental', 'physical'])
    expect(matchesCategories(bowEle, [], 'and')).toBe(true)
    expect(matchesCategories(bowEle, ['bow', 'elemental'], 'and')).toBe(true)
    expect(matchesCategories(bowChaos, ['bow', 'elemental'], 'and')).toBe(false)
    expect(matchesCategories(pureEle, ['bow', 'elemental'], 'and')).toBe(false)
    expect(matchesCategories(bowChaos, ['bow', 'elemental'], 'or')).toBe(true)
    expect(matchesCategories(pureEle, ['bow', 'elemental'], 'or')).toBe(true)
  })

  it('toggles categories cleanly and round-trips URL hash state', () => {
    expect(toggleCategorySelection([], 'bow')).toEqual(['bow'])
    expect(toggleCategorySelection(['bow'], 'elemental')).toEqual(['bow', 'elemental'])
    expect(toggleCategorySelection(['bow', 'elemental'], 'bow')).toEqual(['elemental'])

    expect(parseCategoryHash('bow,elemental,trap,bogus,bow')).toEqual({
      categories: ['bow', 'elemental'],
      favOnly: false,
      warningsMode: false,
    })
    expect(parseCategoryHash('fav')).toEqual({ categories: [], favOnly: true, warningsMode: false })
    expect(parseCategoryHash('trap')).toEqual({ categories: [], favOnly: false, warningsMode: true })

    expect(serializeCategoryHash(['bow', 'elemental'], false, false)).toBe('bow,elemental')
    expect(serializeCategoryHash([], true, false)).toBe('fav')
    expect(serializeCategoryHash(['bow'], true, true)).toBe('trap')
    expect(serializeCategoryHash([], false, false)).toBeNull()
  })

  it('sanitizes secondaryCategories on imported packs', () => {
    const res = validateImportedPack({
      id: 'multi-cat-test',
      title: 'Bow Elemental Test',
      classes: ['Ranger'],
      category: 'bow',
      secondaryCategories: ['elemental', 'bow', 'trap', 'elemental', 'tech'],
    })
    expect(res.error).toBeNull()
    expect(res.pack?.builds[0].secondaryCategories).toEqual(['elemental', 'tech'])
  })

  it('supports real Bow + Elemental intersections in generated packs.json', () => {
    const packs = JSON.parse(fs.readFileSync(path.join(DATA, 'packs.json'), 'utf-8')) as BuildPack[]
    const builds = packs.flatMap((p) => p.builds)
    const nonTraps = builds.filter((b) => b.kind !== 'trap')
    const traps = builds.filter((b) => b.kind === 'trap')

    for (const t of traps) {
      expect(t.secondaryCategories ?? [], t.id).toEqual([])
    }
    for (const b of nonTraps) {
      const sec = b.secondaryCategories ?? []
      expect(sec.includes(b.category), `${b.id} duplicates primary`).toBe(false)
      expect(sec.includes('trap'), `${b.id} includes trap`).toBe(false)
      expect(new Set(sec).size, `${b.id} duplicate secondary`).toBe(sec.length)
    }

    const bowEle = nonTraps.filter((b) => matchesCategories(b, ['bow', 'elemental'], 'and'))
    expect(bowEle.length).toBeGreaterThanOrEqual(10)
  })
})
