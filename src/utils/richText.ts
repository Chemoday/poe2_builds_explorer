export type RichSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'entity'; key: string }

// Safe zero-v-html tokenizer for [[Entity]], **bold**, `code`, <b>, <i>, <code>
const TOKEN_RE =
  /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`|<b>[\s\S]*?<\/b>|<i>[\s\S]*?<\/i>|<code>[\s\S]*?<\/code>)/gi

export function parseRichText(input: string | null | undefined): RichSegment[] {
  const src = String(input ?? '')
  if (!src) return []
  const segments: RichSegment[] = []
  let last = 0
  TOKEN_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TOKEN_RE.exec(src)) !== null) {
    if (m.index > last) {
      segments.push({ type: 'text', value: src.slice(last, m.index) })
    }
    const raw = m[0]
    if (raw.startsWith('[[') && raw.endsWith(']]')) {
      segments.push({ type: 'entity', key: raw.slice(2, -2).trim() })
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      segments.push({ type: 'bold', value: raw.slice(2, -2) })
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      segments.push({ type: 'code', value: raw.slice(1, -1) })
    } else if (/^<b>/i.test(raw)) {
      segments.push({ type: 'bold', value: raw.slice(3, -4) })
    } else if (/^<i>/i.test(raw)) {
      segments.push({ type: 'italic', value: raw.slice(3, -4) })
    } else if (/^<code>/i.test(raw)) {
      segments.push({ type: 'code', value: raw.slice(6, -7) })
    } else {
      segments.push({ type: 'text', value: raw })
    }
    last = m.index + raw.length
  }
  if (last < src.length) {
    segments.push({ type: 'text', value: src.slice(last) })
  }
  return segments
}
