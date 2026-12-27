import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..')

function walkFiles(dir: string): string[] {
  const out: string[] = []
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) out.push(...walkFiles(full))
    else if (/\.(css|vue|ts)$/.test(ent.name)) out.push(full)
  }
  return out
}

describe('CSS custom properties integrity', () => {
  it('defines every var(--...) used across src/ (prevents invisible bars like --violet)', () => {
    const files = walkFiles(path.join(ROOT, 'src'))
    const defined = new Set<string>()
    const used = new Set<string>()
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf-8')
      for (const m of text.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) defined.add(m[1])
      for (const m of text.matchAll(/var\((--[a-zA-Z0-9-]+)/g)) used.add(m[1])
    }
    const missing = [...used].filter((v) => !defined.has(v))
    expect(missing).toEqual([])
  })
})
