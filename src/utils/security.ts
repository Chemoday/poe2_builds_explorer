import type { BuildCard, BuildCategory, BuildPack, BuildStatus, EntityEntry } from '../types/atlas'
import { computeDetail } from './scoring'

const VALID_CATEGORIES = new Set<BuildCategory>([
  'popular',
  'elemental',
  'chaos',
  'physical',
  'bow',
  'spear',
  'trigger',
  'staff',
  'tech',
])
const VALID_CLASSES = new Set([
  'Witch',
  'Ranger',
  'Duelist',
  'Shadow',
  'Warrior',
  'Sorceress',
  'Huntress',
  'Mercenary',
  'Monk',
  'Druid',
])
const VALID_STATUS = new Set<BuildStatus>(['verified', 'partial', 'needs_test', 'deprecated'])

export function safeHttpsUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export function ddsToPoe2dbIcon(ent: EntityEntry | undefined, ext: 'webp' | 'png' = 'webp'): string | null {
  if (!ent?.dds) return null
  const clean = ent.dds
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.(dds|webp|png)$/i, '')
  if (!clean || clean.includes('..')) return null
  const artPath = /^art\//i.test(clean) ? clean : `Art/${clean}`
  const url = `https://cdn.poe2db.tw/image/${artPath}.${ext}`
  return safeHttpsUrl(url)
}

export function validateImportedPack(raw: unknown): { pack: BuildPack | null; error: string | null } {
  if (!raw || typeof raw !== 'object') {
    return { pack: null, error: 'Root value must be a JSON object.' }
  }
  const obj = raw as Record<string, unknown>
  let packId = 'imported-' + Date.now()
  let title = 'Imported Pack'
  let rawBuilds: unknown[] = []

  if (Array.isArray(obj.builds)) {
    packId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : packId
    title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : title
    rawBuilds = obj.builds
  } else if (typeof obj.title === 'string' && Array.isArray(obj.classes)) {
    rawBuilds = [obj]
    packId = typeof obj.id === 'string' && obj.id.trim() ? `single-${obj.id.trim()}` : packId
    title = obj.title
  } else {
    return { pack: null, error: 'Expected BuildPack ({ id, title, builds: [] }) or a single BuildCard.' }
  }

  const normalized: BuildCard[] = []
  for (let i = 0; i < rawBuilds.length; i++) {
    const b = rawBuilds[i]
    if (!b || typeof b !== 'object') {
      return { pack: null, error: `builds[${i}] must be an object.` }
    }
    const r = b as Record<string, unknown>
    // Older exports may still contain retired warning cards
    if (r.kind === 'trap' || r.category === 'trap') continue
    const bid = typeof r.id === 'string' ? r.id.trim() : ''
    if (!/^[a-z0-9][a-z0-9-]*$/.test(bid)) {
      return { pack: null, error: `builds[${i}].id must match /^[a-z0-9][a-z0-9-]*$/` }
    }
    const classes = Array.isArray(r.classes) ? r.classes.filter((x): x is string => typeof x === 'string') : []
    if (!classes.length || classes.some((c) => !VALID_CLASSES.has(c))) {
      return { pack: null, error: `builds[${i}].classes contains invalid class names.` }
    }
    const category = (typeof r.category === 'string' ? r.category : 'tech') as BuildCategory
    if (!VALID_CATEGORIES.has(category)) {
      return { pack: null, error: `builds[${i}].category "${category}" is invalid.` }
    }
    const kind = r.kind === 'note' ? 'note' : 'build'
    const secondaryCategories: BuildCategory[] =
      !Array.isArray(r.secondaryCategories)
        ? []
        : [...new Set(
            r.secondaryCategories.filter(
              (x): x is BuildCategory =>
                typeof x === 'string' &&
                VALID_CATEGORIES.has(x as BuildCategory) &&
                x !== category,
            ),
          )]
    const status = (typeof r.status === 'string' && VALID_STATUS.has(r.status as BuildStatus)
      ? r.status
      : 'needs_test') as BuildStatus
    const rawProf = (r.profile && typeof r.profile === 'object' ? r.profile : {}) as Record<string, unknown>
    const pickNum = (k: string): number | null =>
      typeof rawProf[k] === 'number' && rawProf[k] >= 0 && rawProf[k] <= 5 ? (rawProf[k] as number) : null

    const card: BuildCard = {
      schemaVersion: 1,
      id: bid,
      packId,
      legacyId: typeof r.legacyId === 'number' ? r.legacyId : null,
      kind,
      title: String(r.title || bid),
      short: String(r.short || ''),
      classes,
      ascendancies: Array.isArray(r.ascendancies)
        ? r.ascendancies.filter((x): x is string => typeof x === 'string')
        : [],
      category,
      ...(secondaryCategories.length ? { secondaryCategories } : {}),
      round: String(r.round || 'Imported'),
      isNewPatch: Boolean(r.isNewPatch),
      status,
      statusNote: String(r.statusNote || ''),
      tags: Array.isArray(r.tags) ? r.tags.filter((x): x is string => typeof x === 'string') : [],
      referenceLinks: Array.isArray(r.referenceLinks)
        ? r.referenceLinks
            .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
            .map((x) => ({
              label: String(x.label || 'Link'),
              url: safeHttpsUrl(typeof x.url === 'string' ? x.url : null) || '',
              kind: (x.kind === 'pob' || x.kind === 'guide' ? x.kind : 'ninja') as 'ninja' | 'pob' | 'guide',
            }))
            .filter((x) => Boolean(x.url))
        : [],
      primaryIcons: Array.isArray(r.primaryIcons)
        ? r.primaryIcons.filter((x): x is string => typeof x === 'string')
        : [],
      keyUniques: Array.isArray(r.keyUniques)
        ? r.keyUniques.filter((x): x is string => typeof x === 'string')
        : [],
      entities: Array.isArray(r.entities) ? r.entities.filter((x): x is string => typeof x === 'string') : [],
      flow: Array.isArray(r.flow)
        ? (r.flow.filter((x) => Array.isArray(x) && x.length >= 2).map((x) => [String(x[0]), String(x[1])]) as [
            string,
            string,
          ][])
        : [],
      mechanics: Array.isArray(r.mechanics) ? r.mechanics.map(String) : [],
      caveats: Array.isArray(r.caveats) ? r.caveats.map(String) : [],
      profile: {
        dmg: pickNum('dmg'),
        surv: pickNum('surv'),
        clear: pickNum('clear'),
        boss: pickNum('boss'),
        budget: pickNum('budget'),
        novelty: pickNum('novelty'),
      },
      provenance: {
        source: String((r.provenance as Record<string, unknown> | undefined)?.source || 'imported'),
        patchVerified: String((r.provenance as Record<string, unknown> | undefined)?.patchVerified || 'unknown'),
        verifiedInGame: Boolean((r.provenance as Record<string, unknown> | undefined)?.verifiedInGame),
        updatedAt: String((r.provenance as Record<string, unknown> | undefined)?.updatedAt || new Date().toISOString().slice(0, 10)),
        updatedBy: String((r.provenance as Record<string, unknown> | undefined)?.updatedBy || 'user-import'),
        pobCodePath: null,
        buildFile: null,
      },
      deepGuide: (r.deepGuide && typeof r.deepGuide === 'object' ? r.deepGuide : null) as BuildCard['deepGuide'],
      detailLevel: 'brief',
      missingSections: [],
      isImported: true,
    }
    const { detailLevel, missingSections } = computeDetail(card)
    card.detailLevel = detailLevel
    card.missingSections = missingSections
    normalized.push(card)
  }
  if (!normalized.length) {
    return { pack: null, error: 'The pack contains no build cards.' }
  }

  return {
    pack: {
      schemaVersion: 1,
      id: packId,
      title,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      patch: typeof obj.patch === 'string' ? obj.patch : undefined,
      league: typeof obj.league === 'string' ? obj.league : undefined,
      updatedAt: new Date().toISOString().slice(0, 10),
      buildCount: normalized.length,
      builds: normalized,
      isImported: true,
    },
    error: null,
  }
}
