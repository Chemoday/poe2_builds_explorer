const SAFE_SLUG_RE = /^[a-zA-Z0-9._-]+$/

export type ParsedAtlasHash =
  | { kind: 'empty' }
  | { kind: 'slug'; id: string }
  | { kind: 'params'; params: URLSearchParams }

function decodeSafe(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function parseAtlasHash(rawHash: string): ParsedAtlasHash {
  const hash = rawHash.replace(/^#/, '').trim()
  if (!hash) return { kind: 'empty' }
  if (hash.includes('=')) {
    return { kind: 'params', params: new URLSearchParams(hash) }
  }
  const id = decodeSafe(hash)
  if (!id || !SAFE_SLUG_RE.test(id)) return { kind: 'empty' }
  return { kind: 'slug', id }
}

export function buildShareUrl(baseHref: string, buildId: string): string {
  const cleanBase = baseHref.split('#')[0]
  const encoded = /^[a-zA-Z0-9_-]+$/.test(buildId) ? buildId : encodeURIComponent(buildId)
  return `${cleanBase}#${encoded}`
}

export async function copyShareText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback for non-secure contexts
    }
  }
  if (typeof document === 'undefined') return false
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  area.style.pointerEvents = 'none'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  } finally {
    document.body.removeChild(area)
  }
  return ok
}
