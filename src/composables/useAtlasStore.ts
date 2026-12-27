import { computed, reactive, ref } from 'vue'
import { MESSAGES } from '../i18n/messages'
import type {
  BuildCard,
  BuildCategory,
  BuildPack,
  ClassMeta,
  DetailFilter,
  EntityEntry,
  GuideTab,
  Locale,
  ManifestData,
  PricesData,
  SortMode,
} from '../types/atlas'
import { sortBuilds } from '../utils/scoring'

const LS_FAV = 'poe2_build_atlas_favs_v1'
const LS_IMPORTS = 'poe2_build_atlas_imports_v1'
const LS_LOCALE = 'poe2_build_atlas_locale_v1'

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
  const locale = ref<Locale>(readStorage<Locale>(LS_LOCALE, 'en') === 'ru' ? 'ru' : 'en')

  const manifest = ref<ManifestData | null>(null)
  const classes = ref<ClassMeta[]>([])
  const entities = ref<Record<string, EntityEntry>>({})
  const prices = ref<PricesData | null>(null)
  const builtInPacks = ref<BuildPack[]>([])
  const importedPacks = ref<BuildPack[]>(readStorage<BuildPack[]>(LS_IMPORTS, []))
  const favIds = ref<Set<string>>(new Set(readStorage<string[]>(LS_FAV, [])))

  const filters = reactive({
    category: 'all' as 'all' | 'fav' | BuildCategory,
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

  const t = computed(() => MESSAGES[locale.value])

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
    const order: BuildCategory[] = [
      'popular',
      'elemental',
      'chaos',
      'physical',
      'bow',
      'spear',
      'trigger',
      'staff',
      'tech',
    ]
    const scope =
      filters.className === 'all'
        ? allBuilds.value.filter((b) => b.kind !== 'trap')
        : allBuilds.value.filter((b) => b.kind !== 'trap' && b.classes.includes(filters.className))
    const present = new Set(scope.map((b) => b.category))
    return order.filter((c) => present.has(c))
  })

  const availableWarningsCount = computed<number>(() => {
    return allBuilds.value.filter(
      (b) => b.kind === 'trap' && (filters.className === 'all' || b.classes.includes(filters.className)),
    ).length
  })

  const filteredBuilds = computed(() => {
    const q = filters.query.trim().toLowerCase()
    const warningsMode = filters.category === 'trap'
    const matched = allBuilds.value.filter((b) => {
      if (warningsMode) {
        if (b.kind !== 'trap') return false
      } else {
        if (b.kind === 'trap') return false
        if (filters.category === 'fav' && !favIds.value.has(b.id)) return false
        if (filters.category !== 'all' && filters.category !== 'fav' && b.category !== filters.category) return false
      }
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
    })
    return sortBuilds(matched, filters.sort)
  })

  const selectedBuild = computed<BuildCard | null>(() => {
    const list = filteredBuilds.value
    if (!list.length) return null
    return list.find((b) => b.id === filters.selectedId) || list[0]
  })

  const activeStat = computed<'all' | 'full' | 'incomplete' | 'trap' | 'fav' | null>(() => {
    if (filters.category === 'trap') return 'trap'
    if (filters.category === 'fav') return 'fav'
    if (filters.category !== 'all') return null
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

  function setLocale(next: Locale) {
    locale.value = next
    if (typeof document !== 'undefined') document.documentElement.lang = next
    writeStorage(LS_LOCALE, next)
  }

  function setCategoryFilter(cat: 'all' | 'fav' | BuildCategory) {
    filters.category = cat
    if (cat === 'trap') {
      filters.detail = 'all'
    }
  }

  function setClassFilter(cls: string) {
    filters.className = cls
    if (cls !== 'all') {
      const meta = classes.value.find((c) => c.name === cls)
      if (filters.ascendancy !== 'all' && !meta?.ascendancies.includes(filters.ascendancy)) {
        filters.ascendancy = 'all'
      }
      if (filters.category === 'trap') {
        const hasWarnings = allBuilds.value.some((b) => b.kind === 'trap' && b.classes.includes(cls))
        if (!hasWarnings) filters.category = 'all'
      } else if (filters.category !== 'all' && filters.category !== 'fav') {
        const allowedCats = new Set(
          allBuilds.value.filter((b) => b.kind !== 'trap' && b.classes.includes(cls)).map((b) => b.category),
        )
        if (!allowedCats.has(filters.category)) filters.category = 'all'
      }
    }
  }

  function applyStatFilter(target: 'all' | 'full' | 'incomplete' | 'trap' | 'fav') {
    resetFilters()
    if (target === 'full') filters.detail = 'full'
    else if (target === 'incomplete') filters.detail = 'incomplete'
    else if (target === 'trap') filters.category = 'trap'
    else if (target === 'fav') filters.category = 'fav'
  }

  function toggleFav(id: string) {
    const next = new Set(favIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    favIds.value = next
    writeStorage(LS_FAV, [...next])
  }

  function resetFilters() {
    filters.category = 'all'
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
    const hash = window.location.hash.replace(/^#/, '')
    if (!hash) return
    const params = new URLSearchParams(hash)
    const id = params.get('id')
    if (id) filters.selectedId = id
    const cls = params.get('class')
    if (cls) filters.className = cls
    const asc = params.get('asc')
    if (asc) filters.ascendancy = asc
    const cat = params.get('cat')
    if (cat) filters.category = cat as typeof filters.category
    const det = params.get('detail')
    if (det) filters.detail = det as DetailFilter
    const sort = params.get('sort')
    if (sort) filters.sort = sort as SortMode
  }

  function pushHash() {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams()
    if (filters.selectedId) params.set('id', filters.selectedId)
    if (filters.className !== 'all') params.set('class', filters.className)
    if (filters.ascendancy !== 'all') params.set('asc', filters.ascendancy)
    if (filters.category !== 'all') params.set('cat', filters.category)
    if (filters.detail !== 'all') params.set('detail', filters.detail)
    if (filters.sort !== 'default') params.set('sort', filters.sort)
    const s = params.toString()
    history.replaceState(null, '', s ? `#${s}` : window.location.pathname)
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
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : String(err)
    } finally {
      loading.value = false
    }
  }

  return {
    loading,
    loadError,
    locale,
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
    filters,
    availableClasses,
    availableAscendancies,
    availableCategories,
    availableWarningsCount,
    filteredBuilds,
    selectedBuild,
    activeStat,
    stats,
    setLocale,
    setCategoryFilter,
    setClassFilter,
    applyStatFilter,
    toggleFav,
    resetFilters,
    addImportedPack,
    removeImportedPack,
    pushHash,
    loadData,
  }
}

export type AtlasStore = ReturnType<typeof useAtlasStore>
