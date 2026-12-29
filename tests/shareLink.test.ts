import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildShareUrl, parseAtlasHash } from '../src/utils/shareLink'
import type { BuildPack } from '../src/types/atlas'

const DATA = path.resolve(__dirname, '../public/data')

describe('share links and bare-slug hash routing', () => {
  it('parses empty, bare-slug, and legacy param hashes cleanly', () => {
    expect(parseAtlasHash('')).toEqual({ kind: 'empty' })
    expect(parseAtlasHash('#')).toEqual({ kind: 'empty' })
    expect(parseAtlasHash('#bm-nocturne-parry-arcane-caster')).toEqual({
      kind: 'slug',
      id: 'bm-nocturne-parry-arcane-caster',
    })
    expect(parseAtlasHash('#bad<script>')).toEqual({ kind: 'empty' })

    const parsed = parseAtlasHash('#id=test-build&class=Druid&cat=elemental,tech')
    expect(parsed.kind).toBe('params')
    if (parsed.kind === 'params') {
      expect(parsed.params.get('id')).toBe('test-build')
      expect(parsed.params.get('class')).toBe('Druid')
      expect(parsed.params.get('cat')).toBe('elemental,tech')
    }
  })

  it('builds minimal zero-encoding share URLs while preserving subpath and query', () => {
    expect(
      buildShareUrl('https://chemoday.github.io/poe2_builds_explorer/#id=old&class=Witch', 'eat-snap-no-cooldown-remnant-engine'),
    ).toBe('https://chemoday.github.io/poe2_builds_explorer/#eat-snap-no-cooldown-remnant-engine')

    expect(buildShareUrl('http://127.0.0.1:4173/?preview=1#foo', 'a b')).toBe(
      'http://127.0.0.1:4173/?preview=1#a%20b',
    )
  })

  it('round-trips every real build and trap ID with zero percent-encoding and zero collisions', () => {
    const packs = JSON.parse(fs.readFileSync(path.join(DATA, 'packs.json'), 'utf-8')) as BuildPack[]
    const ids = packs.flatMap((p) => p.builds.map((b) => b.id))
    const seen = new Set<string>()
    for (const id of ids) {
      expect(seen.has(id), `duplicate id: ${id}`).toBe(false)
      seen.add(id)
      const url = buildShareUrl('https://example.com/atlas/', id)
      expect(url, `unexpected percent-encoding for ${id}`).toBe(`https://example.com/atlas/#${id}`)
      const hash = url.slice(url.indexOf('#'))
      expect(parseAtlasHash(hash)).toEqual({ kind: 'slug', id })
    }
  })
})
