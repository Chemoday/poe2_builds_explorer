import { computed, reactive, ref } from 'vue'
import { MESSAGES } from '../i18n/messages'
import type {
  BuildCard,
  BuildCategory,
  BuildCommunityStats,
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
import { fetchAllCommunityStats } from '../services/firebaseComments'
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

export function useAtlasStore() {
  const loading = ref(true)
  const loadError = ref<string | null>(null)

  const manifest = ref<ManifestData | null>(null)
  const classes = ref<ClassMeta[]>([])
  const entities = ref<Record<string, EntityEntry>>({})
  const prices = ref<PricesData | null>(null)
  const builtInPacks = ref<BuildPack[]>([])
  const importedPacks = ref<BuildPack[]>(readStorage<BuildPack[]>(LS_IMPORTS, []))
  const favIds = ref<Set<string>>(new Set(readStorage<string[]>(LS_FAV, [])))
  const communityStats = ref<Record<string, BuildCommunityStats>>({})
  let communityStatsLoaded = false

  const filters = reactive({
    categories: [] as BuildCategory[],
    categoryMode: 'and' as CategoryMatchMode,
    favOnly: false,
    warningsMode: false,
    className: 'all',
    ascendancy: 'all',
    round: 'all',
    packId: 'all',
    detail: 'all' as DetailFilter,
    sort: 'default' as SortMode,
    query: '',
    view: 'focus' as 'focus' | 'grid',
    selectedId: '' as string,
    guideTab: 'skills' as GuideTab,
  })

  const t = computed(() => MESSAGES)

  const allPacks = computed(() => [...builtInPacks.value, ...importedPacks.value])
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
        ? allBuilds.value.filter((b) => b.kind !== 'trap')
        : allBuilds.value.filter((b) => b.kind !== 'trap' && b.classes.includes(filters.className))
    const present = new Set<BuildCategory>()
    for (const b of scope) {
      for (const c of cardCategories(b)) present.add(c)
    }
    return BUILD_CATEGORY_ORDER.filter((c) => present.has(c))
  })

  const availableWarningsCount = computed<number>(() => {
    return allBuilds.value.filter(
      (b) => b.kind === 'trap' && (filters.className === 'all' || b.classes.includes(filters.className)),
    ).length
  })

  function matchesNonCategoryFilters(b: BuildCard, q: string, warningsMode: boolean): boolean {
    if (filters.className !== 'all' && !b.classes.includes(filters.className)) return false
    if (filters.ascendancy !== 'all') {
      const matchesClassWithAnyAsc =
        b.ascendancies.length === 0 && (filters.className === 'all' || b.classes.includes(filters.className))
      if (!b.ascendancies.includes(filters.ascendancy) && !matchesClassWithAnyAsc) return false
    }
    if (filters.round !== 'all' && b.round !== filters.round) return false
    if (filters.packId !== 'all' && b.packId !== filters.packId) return false
    if (!warningsMode) {
      if (filters.detail === 'incomplete' && b.detailLevel !== 'brief' && b.detailLevel !== 'partial') return false
      if (
        filters.detail !== 'all' &&
        filters.detail !== 'incomplete' &&
        b.detailLevel !== filters.detail
      ) {
        return false
      }
    }
    if (q) {
      const hay = [
        b.title,
        b.short,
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
    const warningsMode = filters.warningsMode
    const matched = allBuilds.value.filter((b) => {
      if (warningsMode) {
        if (b.kind !== 'trap') return false
      } else {
        if (b.kind === 'trap') return false
        if (filters.favOnly && !favIds.value.has(b.id)) return false
        if (!matchesCategories(b, filters.categories, filters.categoryMode)) return false
      }
      return matchesNonCategoryFilters(b, q, warningsMode)
    })
    return sortBuilds(matched, filters.sort, communityStats.value)
  })

  const dimCategories = computed<BuildCategory[]>(() => {
    if (filters.warningsMode || !filters.categories.length || filters.categoryMode !== 'and') return []
    const q = filters.query.trim().toLowerCase()
    const base = allBuilds.value.filter(
      (b) =>
        b.kind !== 'trap' &&
        (!filters.favOnly || favIds.value.has(b.id)) &&
        matchesNonCategoryFilters(b, q, false),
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

  const activeStat = computed<'all' | 'full' | 'incomplete' | 'trap' | 'fav' | null>(() => {
    if (filters.warningsMode) return 'trap'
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
      traps: allBuilds.value.filter((b) => b.kind === 'trap').length,
      tooltips: Object.keys(entities.value).length,
      favs: favIds.value.size,
    }
  })

  function clearCategories() {
    filters.warningsMode = false
    filters.favOnly = false
    filters.categories = []
  }

  function toggleCategoryFilter(cat: BuildCategory) {
    filters.warningsMode = false
    filters.categories = toggleCategorySelection(filters.categories, cat)
  }

  function toggleFavFilter() {
    filters.warningsMode = false
    filters.favOnly = !filters.favOnly
  }

  function setWarningsFilter(next = true) {
    filters.warningsMode = next
    if (next) {
      filters.categories = []
      filters.favOnly = false
      filters.detail = 'all'
    }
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
      if (filters.warningsMode) {
        const hasWarnings = allBuilds.value.some((b) => b.kind === 'trap' && b.classes.includes(cls))
        if (!hasWarnings) filters.warningsMode = false
      } else if (filters.categories.length) {
        const allowedCats = new Set<BuildCategory>()
        for (const b of allBuilds.value) {
          if (b.kind !== 'trap' && b.classes.includes(cls)) {
            for (const c of cardCategories(b)) allowedCats.add(c)
          }
        }
        filters.categories = filters.categories.filter((c) => allowedCats.has(c))
      }
    }
  }

  function applyStatFilter(target: 'all' | 'full' | 'incomplete' | 'trap' | 'fav') {
    resetFilters()
    if (target === 'full') filters.detail = 'full'
    else if (target === 'incomplete') filters.detail = 'incomplete'
    else if (target === 'trap') filters.warningsMode = true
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
    filters.warningsMode = false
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
    if (parsed.kind === 'empty') return

    if (parsed.kind === 'slug') {
      const target = allBuilds.value.find((b) => b.id === parsed.id)
      resetFilters()
      filters.selectedId = parsed.id
      filters.view = 'focus'
      if (target?.kind === 'trap') {
        filters.warningsMode = true
      }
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
    filters.warningsMode = parsedCat.warningsMode
    const catMode = params.get('catMode')
    filters.categoryMode = catMode === 'or' ? 'or' : 'and'
    const det = params.get('detail')
    if (det) filters.detail = det as DetailFilter
    const sort = params.get('sort')
    if (sort) filters.sort = sort as SortMode

    if (id) {
      const target = allBuilds.value.find((b) => b.id === id)
      if (target?.kind === 'trap' && !filters.warningsMode) {
        filters.warningsMode = true
        filters.categories = []
        filters.favOnly = false
        filters.detail = 'all'
      }
    }
  }

  function pushHash() {
    if (typeof window === 'undefined') return
    const base = window.location.pathname + window.location.search
    const hasFilters =
      filters.className !== 'all' ||
      filters.ascendancy !== 'all' ||
      filters.categories.length > 0 ||
      filters.favOnly ||
      filters.warningsMode ||
      filters.detail !== 'all' ||
      filters.sort !== 'default'

    if (!hasFilters) {
      if (filters.selectedId) {
        const bareUrl = buildShareUrl(base, filters.selectedId)
        history.replaceState(null, '', bareUrl)
      } else {
        history.replaceState(null, '', base)
      }
      return
    }

    const params = new URLSearchParams()
    if (filters.selectedId) params.set('id', filters.selectedId)
    if (filters.className !== 'all') params.set('class', filters.className)
    if (filters.ascendancy !== 'all') params.set('asc', filters.ascendancy)
    const catStr = serializeCategoryHash(filters.categories, filters.favOnly, filters.warningsMode)
    if (catStr) params.set('cat', catStr)
    if (filters.categories.length && filters.favOnly && !filters.warningsMode) params.set('fav', '1')
    if (filters.categories.length >= 2 && filters.categoryMode === 'or') params.set('catMode', 'or')
    if (filters.detail !== 'all') params.set('detail', filters.detail)
    if (filters.sort !== 'default') params.set('sort', filters.sort)
    const s = params.toString()
    history.replaceState(null, '', s ? `${base}#${s}` : base)
  }

  function setBuildStats(buildId: string, stats: BuildCommunityStats) {
    communityStats.value = {
      ...communityStats.value,
      [buildId]: stats,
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

  async function loadData() {
    loading.value = true
    loadError.value = null
    try {
      const [mRes, cRes, eRes, pRes, prRes] = await Promise.all([
        fetch('./data/manifest.json'),
        fetch('./data/classes.json'),
        fetch('./data/entities.json'),
        fetch('./data/packs.json'),
        fetch('./data/prices.json'),
      ])
      for (const r of [mRes, cRes, eRes, pRes, prRes]) {
        if (!r.ok) throw new Error(`HTTP ${r.status} loading ${r.url}`)
      }
      manifest.value = (await mRes.json()) as ManifestData
      classes.value = (await cRes.json()) as ClassMeta[]
      entities.value = (await eRes.json()) as Record<string, EntityEntry>
      builtInPacks.value = (await pRes.json()) as BuildPack[]
      prices.value = (await prRes.json()) as PricesData
      syncFromHash()
      if (!filters.selectedId && allBuilds.value.length) {
        filters.selectedId = allBuilds.value[0].id
      }
      void loadCommunityStats()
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
    setBuildStats,
    loadCommunityStats,
    filters,
    availableClasses,
    availableAscendancies,
    availableCategories,
    dimCategories,
    availableWarningsCount,
    filteredBuilds,
    selectedBuild,
    activeStat,
    stats,
    clearCategories,
    toggleCategoryFilter,
    toggleFavFilter,
    setWarningsFilter,
    setCategoryMode,
    setClassFilter,
    applyStatFilter,
    toggleFav,
    resetFilters,
    addImportedPack,
    removeImportedPack,
    syncFromHash,
    pushHash,
    loadData,
  }
}

export type AtlasStore = ReturnType<typeof useAtlasStore>
