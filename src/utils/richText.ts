export type RichSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string; children?: RichSegment[] }
  | { type: 'italic'; value: string; children?: RichSegment[] }
  | { type: 'code'; value: string }
  | { type: 'entity'; key: string }

// Safe zero-v-html tokenizer for [[Entity]], **bold**, `code`, <b>, <i>, <code>
const TOKEN_RE =
  /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`|<b>[\s\S]*?<\/b>|<i>[\s\S]*?<\/i>|<code>[\s\S]*?<\/code>)/gi

const MAX_DEPTH = 4

function wrapContainer(
  type: 'bold' | 'italic',
  inner: string,
  depth: number,
): RichSegment {
  if (depth < MAX_DEPTH) {
    const parsed = parseRichText(inner, depth + 1)
    if (parsed.length > 1 || (parsed.length === 1 && parsed[0].type !== 'text')) {
      return { type, value: inner, children: parsed }
    }
  }
  return { type, value: inner }
}

export function parseRichText(input: string | null | undefined, depth = 0): RichSegment[] {
  const src = String(input ?? '')
  if (!src) return []
  const re = new RegExp(TOKEN_RE.source, 'gi')
  const segments: RichSegment[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) {
      segments.push({ type: 'text', value: src.slice(last, m.index) })
    }
    const raw = m[0]
    if (raw.startsWith('[[') && raw.endsWith(']]')) {
      segments.push({ type: 'entity', key: raw.slice(2, -2).trim() })
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      segments.push(wrapContainer('bold', raw.slice(2, -2), depth))
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      segments.push({ type: 'code', value: raw.slice(1, -1) })
    } else if (/^<b>/i.test(raw)) {
      segments.push(wrapContainer('bold', raw.slice(3, -4), depth))
    } else if (/^<i>/i.test(raw)) {
      segments.push(wrapContainer('italic', raw.slice(3, -4), depth))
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
