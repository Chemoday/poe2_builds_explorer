import { describe, expect, it } from 'vitest'
import {
  buildPathUrl,
  getAppRootPathname,
  isLocalhostHostname,
  truncateDescription,
} from '../src/utils/seo'

describe('SEO URL and metadata helpers', () => {
  it('resolves app root from root and nested /builds/<id>/ paths', () => {
    expect(getAppRootPathname('/')).toBe('/')
    expect(getAppRootPathname('/poe2_builds_explorer/')).toBe('/poe2_builds_explorer/')
    expect(getAppRootPathname('/builds/druid-shaman-spirit-vessel-forgotten-warden/')).toBe('/')
    expect(
      getAppRootPathname('/poe2_builds_explorer/builds/druid-shaman-spirit-vessel-forgotten-warden/'),
    ).toBe('/poe2_builds_explorer/')
  })

  it('builds clean trailing-slash build URLs without hashes', () => {
    expect(buildPathUrl('/', 'alpha-beta')).toBe('/builds/alpha-beta/')
    expect(buildPathUrl('/poe2_builds_explorer/', 'alpha-beta')).toBe(
      '/poe2_builds_explorer/builds/alpha-beta/',
    )
    expect(buildPathUrl('/poe2_builds_explorer', 'a b')).toBe(
      '/poe2_builds_explorer/builds/a%20b/',
    )
  })

  it('strips [[Entity]] markup and truncates meta descriptions cleanly', () => {
    expect(truncateDescription('Use [[Forgotten Warden]] and [[Sylvan\'s Effigy]].')).toBe(
      "Use Forgotten Warden and Sylvan's Effigy.",
    )
    const longText = 'word '.repeat(50)
    const truncated = truncateDescription(longText, 160)
    expect(truncated.length).toBeLessThanOrEqual(160)
    expect(truncated.endsWith('…')).toBe(true)
  })

  it('detects localhost hostnames only', () => {
    expect(isLocalhostHostname('localhost')).toBe(true)
    expect(isLocalhostHostname('127.0.0.1')).toBe(true)
    expect(isLocalhostHostname('[::1]')).toBe(true)
    expect(isLocalhostHostname('chemoday.github.io')).toBe(false)
    expect(isLocalhostHostname('localhost.example.com')).toBe(false)
  })
})
