import type { ReferenceLink } from '../types/atlas'
import { safeHttpsUrl } from './security'

export interface DisplayReferenceLink extends ReferenceLink {
  safeUrl: string
  displayLabel: string
}

export interface GroupedReferenceLinks {
  pob: DisplayReferenceLink[]
  live: DisplayReferenceLink[]
  guide: DisplayReferenceLink[]
}

const NINJA_PREFIX_RE = /^poe\.ninja(?:\s+tree\s*\+\s*gear|\s+tree|\s+gear)?\s*:\s*/i

export function formatReferenceLabel(link: Pick<ReferenceLink, 'kind' | 'label'>): string {
  const raw = String(link.label ?? '').trim()
  if (link.kind !== 'ninja') return raw
  const stripped = raw.replace(NINJA_PREFIX_RE, '').trim()
  return stripped || raw
}

export function groupReferenceLinks(links?: ReferenceLink[] | null): GroupedReferenceLinks {
  const out: GroupedReferenceLinks = { pob: [], live: [], guide: [] }
  for (const ln of links || []) {
    const safeUrl = safeHttpsUrl(ln.url)
    if (!safeUrl) continue
    const item: DisplayReferenceLink = {
      ...ln,
      safeUrl,
      displayLabel: formatReferenceLabel(ln),
    }
    if (ln.kind === 'pob') out.pob.push(item)
    else if (ln.kind === 'ninja') out.live.push(item)
    else out.guide.push(item)
  }
  return out
}
