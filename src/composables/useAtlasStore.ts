import { computed, reactive, ref } from 'vue'
import { MESSAGES } from '../i18n/messages'
import type {
  BuildCard,
  BuildCategory,
  BuildCommunityStats,
  BuildImproveStats,
  BuildPack,
  CategoryMatchMode,
  ClassMeta,
  DetailFilter,
  EntityEntry,
  GuideTab,
  ManifestData,
  PricesData,
  SortMode,
} from '../types/atlas'
import { isFirebaseConfigured } from '../config/firebase'
import { fetchAllCommunityStats, fetchAllImproveStats } from '../services/firebaseComments'
import { improveDocId } from '../utils/communityStats'
import {
  BUILD_CATEGORY_ORDER,
  cardCategories,
  matchesCategories,
  parseCategoryHash,
  serializeCategoryHash,
  toggleCategorySelection,
} from '../utils/categoryFilter'
import { sortBuilds } from '../utils/scoring'
import { buildShareUrl, parseAtlasHash } from '../utils/shareLink'
import { buildPathUrl, getAppRootPathname, getAtlasBasePrefix, getInitialBuildIdFromPage } from '../utils/seo'

const LS_FAV = 'poe2_build_atlas_favs_v1'
const LS_IMPORTS = 'poe2_build_atlas_imports_v1'

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeStorage(key: string, val: unknown): string | null {
  try {
    localStorage.setItem(key, JSON.stringify(val))
    return null
  } catch (err) {
    return err instanceof Error ? err.message : 'localStorage quota exceeded'
  }
}

// Packs saved in the browser before 2026-12-29 may still contain retired warning cards
function dropRetiredCards(packs: BuildPack[]): BuildPack[] {
  return packs.map((p) => {
    const builds = p.builds.filter((b) => (b.kind as string) !== 'trap')
    return { ...p, builds, buildCount: builds.length }
  })
}

export function useAtlasStore() {
  const loading = ref(true)
  const loadError = ref<string | null>(null)

  const manifest = ref<ManifestData | null>(null)
  const classes = ref<ClassMeta[]>([])
  const entities = ref<Record<string, EntityEntry>>({})
  const prices = ref<PricesData | null>(null)
  const builtInPacks = ref<BuildPack[]>([])
  const importedPacks = ref<BuildPack[]>(dropRetiredCards(readStorage<BuildPack[]>(LS_IMPORTS, [])))
  const favIds = ref<Set<string>>(new Set(readStorage<string[]>(LS_FAV, [])))
  const communityStats = ref<Record<string, BuildCommunityStats>>({})
  const improveStats = ref<Record<string, BuildImproveStats>>({})
  const userPickedView = ref(false)
  let communityStatsLoaded = false
  let improveStatsLoaded = false

  function isMobileViewport(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches
  }

  function hasBuildTargetInUrl(): boolean {
    if (typeof window === 'undefined') return false
    const parsed = parseAtlasHash(window.location.hash)
    if (parsed.kind === 'slug') return true
    if (parsed.kind === 'params' && parsed.params.get('id')) return true
    return Boolean(getInitialBuildIdFromPage())
  }

  function setView(view: 'focus' | 'grid', explicit = true) {
    if (explicit) userPickedView.value = true
    filters.view = view
  }

  const filters = reactive({
    categories: [] as BuildCategory[],
    categoryMode: 'and' as CategoryMatchMode,
    favOnly: false,
    className: 'all',
    ascendancy: 'all',
    round: 'all',
    packId: 'all',
    detail: 'all' as DetailFilter,
    sort: 'default' as SortMode,
    query: '',
    view: 'focus' as 'focus' | 'grid',
    selectedId: '' as string,
    guideTab: 'overview' as GuideTab,
  })

  const t = computed(() => MESSAGES)

  const allPacks = computed(() => [...builtInPacks.value, ...importedPacks.value])
  const packMetaById = computed(() => {
    const map = new Map<string, { title: string; id: string }>()
    for (const p of allPacks.value) map.set(p.id, { title: p.title, id: p.id })
    return map
  })
  const allBuilds = computed<BuildCard[]>(() => allPacks.value.flatMap((p) => p.builds))

  const availableClasses = computed<ClassMeta[]>(() => {
    const present = new Set(allBuilds.value.flatMap((b) => b.classes))
    return classes.value.filter((c) => present.has(c.name))
  })

  const availableAscendancies = computed(() => {
    if (filters.className === 'all') {
      return [...new Set(allBuilds.value.flatMap((b) => b.ascendancies))].sort()
    }
    const found = classes.value.find((c) => c.name === filters.className)
    return found ? found.ascendancies : []
  })

  const availableCategories = computed<BuildCategory[]>(() => {
    const scope =
      filters.className === 'all'
        ? allBuilds.value
        : allBuilds.value.filter((b) => b.classes.includes(filters.className))
    const present = new Set<BuildCategory>()
    for (const b of scope) {
      for (const c of cardCategories(b)) present.add(c)
    }
    return BUILD_CATEGORY_ORDER.filter((c) => present.has(c))
  })

  function matchesNonCategoryFilters(b: BuildCard, q: string): boolean {
    if (filters.className !== 'all' && !b.classes.includes(filters.className)) return false
    if (filters.ascendancy !== 'all') {
      const matchesClassWithAnyAsc =
        b.ascendancies.length === 0 && (filters.className === 'all' || b.classes.includes(filters.className))
      if (!b.ascendancies.includes(filters.ascendancy) && !matchesClassWithAnyAsc) return false
    }
    if (filters.round !== 'all' && b.round !== filters.round) return false
    if (filters.packId !== 'all' && b.packId !== filters.packId) return false
    if (filters.detail === 'incomplete' && b.detailLevel !== 'brief' && b.detailLevel !== 'partial') return false
    if (
      filters.detail !== 'all' &&
      filters.detail !== 'incomplete' &&
      b.detailLevel !== filters.detail
    ) {
      return false
    }
    if (q) {
      const packMeta = packMetaById.value.get(b.packId)
      const hay = [
        b.title,
        b.short,
        packMeta?.title || '',
        packMeta?.id || b.packId,
        ...b.classes,
        ...b.ascendancies,
        ...b.tags,
        ...b.entities,
        ...b.mechanics,
        ...b.caveats,
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  }

  const filteredBuilds = computed(() => {
    const q = filters.query.trim().toLowerCase()
    const matched = allBuilds.value.filter((b) => {
      if (filters.favOnly && !favIds.value.has(b.id)) return false
      if (!matchesCategories(b, filters.categories, filters.categoryMode)) return false
      return matchesNonCategoryFilters(b, q)
    })
    return sortBuilds(matched, filters.sort, communityStats.value, improveStats.value)
  })

  const dimCategories = computed<BuildCategory[]>(() => {
    if (!filters.categories.length || filters.categoryMode !== 'and') return []
    const q = filters.query.trim().toLowerCase()
    const base = allBuilds.value.filter(
      (b) =>
        (!filters.favOnly || favIds.value.has(b.id)) &&
        matchesNonCategoryFilters(b, q),
    )
    const dimmed: BuildCategory[] = []
    for (const cat of availableCategories.value) {
      if (filters.categories.includes(cat)) continue
      const candidate = [...filters.categories, cat]
      if (!base.some((b) => matchesCategories(b, candidate, 'and'))) dimmed.push(cat)
    }
    return dimmed
  })

  const selectedBuild = computed<BuildCard | null>(() => {
    const list = filteredBuilds.value
    if (!list.length) return null
    return list.find((b) => b.id === filters.selectedId) || list[0]
  })

  const activeStat = computed<'all' | 'full' | 'incomplete' | 'fav' | null>(() => {
    if (filters.favOnly && !filters.categories.length) return 'fav'
    if (filters.categories.length || filters.favOnly) return null
    if (filters.detail === 'full') return 'full'
    if (filters.detail === 'incomplete') return 'incomplete'
    if (
      filters.detail === 'all' &&
      filters.className === 'all' &&
      filters.ascendancy === 'all' &&
      filters.packId === 'all' &&
      !filters.query.trim()
    ) {
      return 'all'
    }
    return null
  })

  const stats = computed(() => {
    const builds = allBuilds.value.filter((b) => b.kind === 'build')
    return {
      totalBuilds: builds.length,
      full: builds.filter((b) => b.detailLevel === 'full').length,
      incomplete: builds.filter((b) => b.detailLevel === 'brief' || b.detailLevel === 'partial').length,
      tooltips: Object.keys(entities.value).length,
      favs: allBuilds.value.filter((b) => favIds.value.has(b.id)).length,
    }
  })

  function clearCategories() {
    filters.favOnly = false
    filters.categories = []
  }

  function toggleCategoryFilter(cat: BuildCategory) {
    filters.categories = toggleCategorySelection(filters.categories, cat)
  }

  function toggleFavFilter() {
    filters.favOnly = !filters.favOnly
  }

  function setCategoryMode(mode: CategoryMatchMode) {
    filters.categoryMode = mode
  }

  function setClassFilter(cls: string) {
    filters.className = cls
    if (cls !== 'all') {
      const meta = classes.value.find((c) => c.name === cls)
      if (filters.ascendancy !== 'all' && !meta?.ascendancies.includes(filters.ascendancy)) {
        filters.ascendancy = 'all'
      }
      if (filters.categories.length) {
        const allowedCats = new Set<BuildCategory>()
        for (const b of allBuilds.value) {
          if (b.classes.includes(cls)) {
            for (const c of cardCategories(b)) allowedCats.add(c)
          }
        }
        filters.categories = filters.categories.filter((c) => allowedCats.has(c))
      }
    }
  }

  function applyStatFilter(target: 'all' | 'full' | 'incomplete' | 'fav') {
    resetFilters()
    if (target === 'full') filters.detail = 'full'
    else if (target === 'incomplete') filters.detail = 'incomplete'
    else if (target === 'fav') filters.favOnly = true
  }

  function toggleFav(id: string) {
    const next = new Set(favIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    favIds.value = next
    writeStorage(LS_FAV, [...next])
  }

  function resetFilters() {
    filters.categories = []
    filters.categoryMode = 'and'
    filters.favOnly = false
    filters.className = 'all'
    filters.ascendancy = 'all'
    filters.round = 'all'
    filters.packId = 'all'
    filters.detail = 'all'
    filters.sort = 'default'
    filters.query = ''
  }

  function addImportedPack(pack: BuildPack): string | null {
    const next = [...importedPacks.value.filter((p) => p.id !== pack.id), pack]
    const err = writeStorage(LS_IMPORTS, next)
    if (err) return err
    importedPacks.value = next
    if (pack.builds.length) filters.selectedId = pack.builds[0].id
    return null
  }

  function removeImportedPack(packId: string) {
    const next = importedPacks.value.filter((p) => p.id !== packId)
    importedPacks.value = next
    writeStorage(LS_IMPORTS, next)
    if (filters.packId === packId) filters.packId = 'all'
  }

  function syncFromHash() {
    if (typeof window === 'undefined') return
    const parsed = parseAtlasHash(window.location.hash)
    if (parsed.kind === 'empty') {
      const pageBuildId = getInitialBuildIdFromPage()
      if (pageBuildId) {
        resetFilters()
        filters.selectedId = pageBuildId
        filters.view = 'focus'
      }
      return
    }

    if (parsed.kind === 'slug') {
      resetFilters()
      filters.selectedId = parsed.id
      filters.view = 'focus'
      return
    }

    const { params } = parsed
    const id = params.get('id')
    if (id) {
      filters.selectedId = id
      filters.view = 'focus'
    }
    const cls = params.get('class')
    if (cls) filters.className = cls
    const asc = params.get('asc')
    if (asc) filters.ascendancy = asc
    const parsedCat = parseCategoryHash(params.get('cat'))
    filters.categories = parsedCat.categories
    filters.favOnly = parsedCat.favOnly || params.get('fav') === '1'
    const catMode = params.get('catMode')
    filters.categoryMode = catMode === 'or' ? 'or' : 'and'
    const det = params.get('detail')
    if (det) filters.detail = det as DetailFilter
    const sort = params.get('sort')
    if (sort) filters.sort = sort as SortMode
  }

  function buildCurrentUrl(includeSelectedId = true): string {
    if (typeof window === 'undefined') return ''
    const appRoot = getAppRootPathname(window.location.pathname)
    const base = appRoot + window.location.search
    const hasFilters =
      filters.className !== 'all' ||
      filters.ascendancy !== 'all' ||
      filters.categories.length > 0 ||
      filters.favOnly ||
      filters.detail !== 'all' ||
      filters.sort !== 'default'

    if (!hasFilters) {
      if (includeSelectedId && filters.view === 'focus' && filters.selectedId) {
        return import.meta.env.PROD
          ? `${buildPathUrl(appRoot, filters.selectedId)}${window.location.search}`
          : buildShareUrl(base, filters.selectedId)
      }
      return base
    }

    const params = new URLSearchParams()
    if (includeSelectedId && filters.view === 'focus' && filters.selectedId) params.set('id', filters.selectedId)
    if (filters.className !== 'all') params.set('class', filters.className)
    if (filters.ascendancy !== 'all') params.set('asc', filters.ascendancy)
    const catStr = serializeCategoryHash(filters.categories, filters.favOnly)
    if (catStr) params.set('cat', catStr)
    if (filters.categories.length && filters.favOnly) params.set('fav', '1')
    if (filters.categories.length >= 2 && filters.categoryMode === 'or') params.set('catMode', 'or')
    if (filters.detail !== 'all') params.set('detail', filters.detail)
    if (filters.sort !== 'default') params.set('sort', filters.sort)
    const s = params.toString()
    return s ? `${base}#${s}` : base
  }

  function pushHash(mode: 'replace' | 'push' = 'replace', state: Record<string, unknown> | null = null) {
    if (typeof window === 'undefined') return
    const nextUrl = buildCurrentUrl(true)
    const nextState = state ?? history.state
    if (mode === 'push') {
      history.pushState(nextState, '', nextUrl)
    } else {
      history.replaceState(nextState, '', nextUrl)
    }
  }

  function setBuildStats(buildId: string, stats: BuildCommunityStats) {
    communityStats.value = {
      ...communityStats.value,
      [buildId]: stats,
    }
  }

  function setBuildImproveStats(stats: BuildImproveStats) {
    const key = improveDocId(stats.buildId, stats.rev)
    improveStats.value = {
      ...improveStats.value,
      [key]: stats,
    }
  }

  async function loadCommunityStats() {
    if (communityStatsLoaded || !isFirebaseConfigured()) return
    communityStatsLoaded = true
    try {
      communityStats.value = await fetchAllCommunityStats()
    } catch {
      // Non-fatal: sorting gracefully falls back to 0 counts if Firestore is blocked or rules pending
      communityStatsLoaded = false
    }
  }

  async function loadImproveStats() {
    if (improveStatsLoaded || !isFirebaseConfigured()) return
    improveStatsLoaded = true
    try {
      improveStats.value = await fetchAllImproveStats()
    } catch {
      // Non-fatal: keeps likes, comments, and Request full guide working before updated rules are published
      improveStatsLoaded = false
    }
  }

  async function loadData() {
    loading.value = true
    loadError.value = null
    try {
      const dataPrefix = getAtlasBasePrefix()
      const [mRes, cRes, eRes, pRes, prRes] = await Promise.all([
        fetch(`${dataPrefix}data/manifest.json`),
        fetch(`${dataPrefix}data/classes.json`),
        fetch(`${dataPrefix}data/entities.json`),
        fetch(`${dataPrefix}data/packs.json`),
        fetch(`${dataPrefix}data/prices.json`),
      ])
      for (const r of [mRes, cRes, eRes, pRes, prRes]) {
        if (!r.ok) throw new Error(`HTTP ${r.status} loading ${r.url}`)
      }
      manifest.value = (await mRes.json()) as ManifestData
      classes.value = (await cRes.json()) as ClassMeta[]
      entities.value = (await eRes.json()) as Record<string, EntityEntry>
      builtInPacks.value = (await pRes.json()) as BuildPack[]
      prices.value = (await prRes.json()) as PricesData
      if (!userPickedView.value && !hasBuildTargetInUrl() && isMobileViewport()) {
        filters.view = 'grid'
      }
      syncFromHash()
      if (!filters.selectedId && allBuilds.value.length) {
        filters.selectedId = allBuilds.value[0].id
      }
      void loadCommunityStats()
      void loadImproveStats()
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : String(err)
    } finally {
      loading.value = false
    }
  }

  return {
    loading,
    loadError,
    t,
    manifest,
    classes,
    entities,
    prices,
    builtInPacks,
    importedPacks,
    allPacks,
    allBuilds,
    favIds,
    communityStats,
    improveStats,
    setBuildStats,
    setBuildImproveStats,
    loadCommunityStats,
    loadImproveStats,
    filters,
    availableClasses,
    availableAscendancies,
    availableCategories,
    dimCategories,
    filteredBuilds,
    selectedBuild,
    activeStat,
    stats,
    clearCategories,
    toggleCategoryFilter,
    toggleFavFilter,
    setCategoryMode,
    setClassFilter,
    applyStatFilter,
    toggleFav,
    resetFilters,
    setView,
    userPickedView,
    isMobileViewport,
    hasBuildTargetInUrl,
    buildCurrentUrl,
    addImportedPack,
    removeImportedPack,
    syncFromHash,
    pushHash,
    loadData,
  }
}

export type AtlasStore = ReturnType<typeof useAtlasStore>
