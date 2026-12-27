import { describe, expect, it } from 'vitest'
import { parseRichText } from '../src/utils/richText'

describe('parseRichText', () => {
  it('parses [[Entity]], <code>, <b>, <i>, **bold**, and backtick code cleanly', () => {
    const segs = parseRichText(
      'LmZSorc: [[Frost Wall]] (<code>Rising Tempest + Spell Cascade</code>) + <b>37.4k</b> + <i>cold</i> + **CI** + `1.0.0`',
    )
    expect(segs).toEqual([
      { type: 'text', value: 'LmZSorc: ' },
      { type: 'entity', key: 'Frost Wall' },
      { type: 'text', value: ' (' },
      { type: 'code', value: 'Rising Tempest + Spell Cascade' },
      { type: 'text', value: ') + ' },
      { type: 'bold', value: '37.4k' },
      { type: 'text', value: ' + ' },
      { type: 'italic', value: 'cold' },
      { type: 'text', value: ' + ' },
      { type: 'bold', value: 'CI' },
      { type: 'text', value: ' + ' },
      { type: 'code', value: '1.0.0' },
    ])
  })

  it('never leaks raw <code>/<b>/<i> tokens as text', () => {
    const segs = parseRichText('<code>A + B</code> and <b>C</b> and <i>D</i>')
    const leaked = segs.filter((s) => s.type === 'text' && /<\/?(code|b|i)>/i.test(s.value))
    expect(leaked).toEqual([])
  })

  it('keeps unknown HTML tags as plain harmless text (no v-html XSS)', () => {
    const segs = parseRichText('<script>alert(1)</script>')
    expect(segs).toEqual([{ type: 'text', value: '<script>alert(1)</script>' }])
  })
})
