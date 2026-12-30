import type { BuildCard } from '../types/atlas'

export const DEFAULT_SITE_URL = 'https://chemoday.github.io/poe2_builds_explorer/'
const SAFE_SLUG_RE = /^[a-zA-Z0-9._-]+$/

export function isLocalhostHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase()
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]'
}

export function isLocalhostRuntime(): boolean {
  if (typeof window === 'undefined') return false
  return isLocalhostHostname(window.location.hostname)
}

export function getAtlasBasePrefix(): string {
  if (typeof document === 'undefined') return './'
  const meta = document.querySelector('meta[name="atlas-base"]') as HTMLMetaElement | null
  const val = meta?.content?.trim()
  if (!val) return './'
  return val.endsWith('/') ? val : `${val}/`
}

export function getInitialBuildIdFromPage(): string | null {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="atlas-build-id"]') as HTMLMetaElement | null
    const val = meta?.content?.trim()
    if (val && SAFE_SLUG_RE.test(val)) return val
  }
  if (typeof window !== 'undefined') {
    const m = window.location.pathname.match(/\/builds\/([^/]+)\/?$/)
    if (m && SAFE_SLUG_RE.test(m[1])) return m[1]
  }
  return null
}

export function getAppRootPathname(pathname: string): string {
  const stripped = pathname.replace(/\/builds\/[^/]+\/?$/, '/')
  return stripped.endsWith('/') ? stripped : `${stripped}/`
}

export function buildPathUrl(appRootPath: string, buildId: string): string {
  const root = appRootPath.endsWith('/') ? appRootPath : `${appRootPath}/`
  const encoded = /^[a-zA-Z0-9_-]+$/.test(buildId) ? buildId : encodeURIComponent(buildId)
  return `${root}builds/${encoded}/`
}

export function getCanonicalSiteUrl(): string {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
    const href = meta?.href?.trim()
    if (href && /^https?:\/\//.test(href)) {
      return href.replace(/builds\/[^/]+\/?$/, '')
    }
  }
  return DEFAULT_SITE_URL
}

export function getCanonicalBuildUrl(buildId: string): string {
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    const root = getAppRootPathname(window.location.pathname)
    return `${window.location.origin}${buildPathUrl(root, buildId)}`
  }
  return `${DEFAULT_SITE_URL}builds/${encodeURIComponent(buildId)}/`
}

function setMetaByName(name: string, content: string) {
  if (typeof document === 'undefined') return
  let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute('name', name)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setMetaByProperty(property: string, content: string) {
  if (typeof document === 'undefined') return
  let el = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute('property', property)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(url: string) {
  if (typeof document === 'undefined') return
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', url)
}

export function truncateDescription(text: string, maxLen = 160): string {
  const clean = text.replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`
}

export function updateDocumentSeo(build: BuildCard | null) {
  if (typeof document === 'undefined') return
  const siteRoot = getCanonicalSiteUrl()
  if (!build) {
    const title = 'PoE2 Build Atlas · Conquerors of Wraeclast'
    const desc =
      'Explore Path of Exile 2 builds for Conquerors of Wraeclast (1.0): skill links, passive trees, PoB2 exports, unique gear, ratings, and off-meta ideas.'
    document.title = title
    setMetaByName('description', desc)
    setMetaByName('robots', 'index,follow')
    setCanonical(siteRoot)
    setMetaByProperty('og:title', title)
    setMetaByProperty('og:description', desc)
    setMetaByProperty('og:url', siteRoot)
    setMetaByName('twitter:title', title)
    setMetaByName('twitter:description', desc)
    return
  }

  const cls = [...build.classes, ...build.ascendancies].filter(Boolean).join(' / ')
  const title = `${build.title}${cls ? ` (${cls})` : ''} · PoE2 Build Atlas`
  const desc = truncateDescription(build.short || build.statusNote || build.title)
  const url = `${siteRoot}builds/${encodeURIComponent(build.id)}/`
  const robots = build.status === 'deprecated' ? 'noindex,follow' : 'index,follow'

  document.title = title
  setMetaByName('description', desc)
  setMetaByName('robots', robots)
  setCanonical(url)
  setMetaByProperty('og:title', title)
  setMetaByProperty('og:description', desc)
  setMetaByProperty('og:url', url)
  setMetaByName('twitter:title', title)
  setMetaByName('twitter:description', desc)
}
