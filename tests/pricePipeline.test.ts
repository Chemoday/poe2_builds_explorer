import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PricesData } from '../src/types/atlas'

const DATA = path.resolve(__dirname, '../public/data')

describe('price pipeline metadata', () => {
  it('tracks snapshotDate, bookDate, and per-item priceSource cleanly', () => {
    const prices = JSON.parse(fs.readFileSync(path.join(DATA, 'prices.json'), 'utf-8')) as PricesData
    expect(prices.snapshotDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(prices.bookDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(prices.exPerDiv).toBeGreaterThan(100)

    const allowedSources = new Set(['poe2scout', 'price_book', 'missing'])
    for (const [name, info] of Object.entries(prices.items)) {
      expect(allowedSources.has(info.priceSource || ''), name).toBe(true)
      if (info.priceSource === 'missing') {
        expect(info.priceKind, name).toBe('missing')
        expect(info.ex, name).toBeNull()
        expect(info.div, name).toBeNull()
      } else {
        expect(info.ex, name).toBeGreaterThan(0)
        expect(info.div, name).toBeGreaterThanOrEqual(0)
      }
      if (info.priceSource === 'price_book') {
        expect(info.date, name).toBe(prices.bookDate)
      }
    }
  })
})
