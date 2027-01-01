import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { computeDetail } from '../src/utils/scoring'
import type { BuildPack, ClassMeta, EntityEntry, ManifestData, PricesData } from '../src/types/atlas'

const DATA = path.resolve(__dirname, '../public/data')

function readJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf-8')) as T
}

describe('public/data integrity', () => {
  const manifest = readJson<ManifestData>('manifest.json')
  const classes = readJson<ClassMeta[]>('classes.json')
  const entities = readJson<Record<string, EntityEntry>>('entities.json')
  const packs = readJson<BuildPack[]>('packs.json')
  const prices = readJson<PricesData>('prices.json')
  const queue = readJson<{ total: number; items: { id: string; detailLevel: string }[] }>('incomplete_queue.json')

  it('defaults to English locale and has all 10 PoE2 classes', () => {
    expect(manifest.defaultLocale).toBe('en')
    expect(classes).toHaveLength(10)
    expect(classes.some((c) => c.name === 'Sorceress')).toBe(true)
    expect(classes.some((c) => c.name === 'Ranger')).toBe(true)
  })

  it('contains unique cards across all packs with valid kinds, guides, and queue parity', () => {
    const all = packs.flatMap((p) => p.builds)
    expect(packs.length).toBeGreaterThanOrEqual(3)
    expect(packs.some((p) => p.id === 'ranger-bow-spear')).toBe(true)
    expect(packs.some((p) => p.id === 'sorceress-spell')).toBe(true)
    expect(packs.some((p) => p.id === 'shadow-builds')).toBe(true)
    expect(all.length).toBeGreaterThanOrEqual(103)
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length)
    expect(all.every((b) => b.kind === 'build' || b.kind === 'note')).toBe(true)
    expect(all.filter((b) => b.detailLevel === 'full').length).toBeGreaterThanOrEqual(6)
    expect(queue.items.every((x) => x.detailLevel === 'brief' || x.detailLevel === 'partial')).toBe(true)
    expect(queue.total).toBe(all.filter((b) => b.detailLevel === 'brief' || b.detailLevel === 'partial').length)
  })

  it('matches Python compute_detail parity with TypeScript computeDetail', () => {
    for (const p of packs) {
      for (const b of p.builds) {
        const tsRes = computeDetail(b)
        expect(tsRes.detailLevel, b.id).toBe(b.detailLevel)
        expect(tsRes.missingSections, b.id).toEqual(b.missingSections)
      }
    }
  })

  it('preserves 1.0.0–1.0.1 patch overrides and real price metadata', () => {
    expect(entities['Astral Projection']?.overrideReason).toBe('patch_drift')
    expect(entities["Atziri's Allure"]?.overrideReason).toBe('patch_drift')
    expect(entities["Rakiata's Flow"]?.overrideReason).toBe('patch_drift')
    expect(entities["Morrigan's Insight"]?.name).toBe("Mórrigan's Insight")
    expect(entities['Nightguard']?.kind).toBe('keyword')
    expect(prices.exPerDiv).toBeGreaterThan(100)
    expect(prices.items['Prism of Belief']?.priceKind).toBe('floor_random')
  })

  it('has valid https:// poe.ninja referenceLinks on meta builds', () => {
    const all = packs.flatMap((p) => p.builds)
    for (const b of all) {
      for (const ln of b.referenceLinks ?? []) {
        expect(ln.url.startsWith('https://'), `${b.id}:${ln.label}`).toBe(true)
      }
    }
    const metaIds = [101, 102, 103, 104, 105, 106]
    for (const lid of metaIds) {
      const card = all.find((b) => b.packId === 'sorceress-spell' && b.legacyId === lid)
      expect(card?.referenceLinks?.length ?? 0, `sorc #${lid}`).toBeGreaterThan(0)
    }
  })

  it('ships valid .build downloads only for full cards that reference them', () => {
    const all = packs.flatMap((p) => p.builds)
    const withBuildFile = all.filter((b) => b.provenance?.buildFile)
    expect(withBuildFile.length).toBeGreaterThanOrEqual(1)
    for (const b of withBuildFile) {
      expect(b.detailLevel, `${b.id} must be full`).toBe('full')
      const bf = b.provenance.buildFile as string
      expect(bf).toMatch(/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.build$/)
      const fullPath = path.join(DATA, 'build_files', bf)
      expect(fs.existsSync(fullPath), `${b.id} missing ${fullPath}`).toBe(true)
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as Record<string, unknown>
      expect(Array.isArray(parsed.passives), `${b.id} passives`).toBe(true)
      expect(Array.isArray(parsed.skills), `${b.id} skills`).toBe(true)
    }
  })
})
