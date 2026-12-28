import { describe, expect, it } from 'vitest'
import { formatReferenceLabel, groupReferenceLinks } from '../src/utils/referenceLinks'

describe('referenceLinks helpers', () => {
  it('strips redundant poe.ninja prefixes from live player link labels', () => {
    expect(
      formatReferenceLabel({
        kind: 'ninja',
        label: 'poe.ninja tree + gear: uwalover (Pathfinder L93)',
      }),
    ).toBe('uwalover (Pathfinder L93)')

    expect(
      formatReferenceLabel({
        kind: 'ninja',
        label: 'poe.ninja: BowsForever (Deadeye L98)',
      }),
    ).toBe('BowsForever (Deadeye L98)')

    expect(
      formatReferenceLabel({
        kind: 'ninja',
        label: 'ssdd_ (sc_trade Infiltrator L96)',
      }),
    ).toBe('ssdd_ (sc_trade Infiltrator L96)')

    expect(
      formatReferenceLabel({
        kind: 'ninja',
        label: 'poe.ninja:   ',
      }),
    ).toBe('poe.ninja:')

    expect(
      formatReferenceLabel({
        kind: 'pob',
        label: 'Passive tree + gear + gems (PoB2 on poe.ninja)',
      }),
    ).toBe('Passive tree + gear + gems (PoB2 on poe.ninja)')
  })

  it('groups safe links into pob, live, and guide and drops unsafe URLs', () => {
    const grouped = groupReferenceLinks([
      {
        kind: 'pob',
        label: 'Passive tree + gear + gems (PoB2 on poe.ninja)',
        url: 'https://poe.ninja/poe2/pob/33e3b',
      },
      {
        kind: 'ninja',
        label: 'poe.ninja tree + gear: uwalover (Pathfinder L93)',
        url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast/character/aho1192-1007/uwalover',
      },
      {
        kind: 'guide',
        label: 'Written guide',
        url: 'https://example.com/guide',
      },
      {
        kind: 'ninja',
        label: 'bad link',
        url: 'javascript:alert(1)',
      },
    ])

    expect(grouped.pob).toHaveLength(1)
    expect(grouped.pob[0].safeUrl).toBe('https://poe.ninja/poe2/pob/33e3b')
    expect(grouped.live).toHaveLength(1)
    expect(grouped.live[0].displayLabel).toBe('uwalover (Pathfinder L93)')
    expect(grouped.guide).toHaveLength(1)
    expect(grouped.guide[0].displayLabel).toBe('Written guide')
  })
})
