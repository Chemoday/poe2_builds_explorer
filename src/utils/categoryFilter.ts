import type { BuildCard, BuildCategory, CategoryMatchMode } from '../types/atlas'

export const BUILD_CATEGORY_ORDER: BuildCategory[] = [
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

const VALID_BUILD_CATS = new Set<BuildCategory>(BUILD_CATEGORY_ORDER)

export function cardCategories(card: Pick<BuildCard, 'category' | 'secondaryCategories'>): BuildCategory[] {
  const out: BuildCategory[] = [card.category]
  for (const sc of card.secondaryCategories || []) {
    if (!out.includes(sc)) out.push(sc)
  }
  return out
}

export function matchesCategories(
  card: Pick<BuildCard, 'category' | 'secondaryCategories'>,
  selected: BuildCategory[],
  mode: CategoryMatchMode = 'and',
): boolean {
  if (!selected.length) return true
  const have = cardCategories(card)
  return mode === 'or' ? selected.some((c) => have.includes(c)) : selected.every((c) => have.includes(c))
}

export function toggleCategorySelection(selected: BuildCategory[], cat: BuildCategory): BuildCategory[] {
  if (selected.includes(cat)) return selected.filter((c) => c !== cat)
  return [...selected, cat]
}

export function parseCategoryHash(raw: string | null): {
  categories: BuildCategory[]
  favOnly: boolean
  warningsMode: boolean
} {
  if (!raw || raw === 'all') return { categories: [], favOnly: false, warningsMode: false }
  if (raw === 'trap') return { categories: [], favOnly: false, warningsMode: true }
  if (raw === 'fav') return { categories: [], favOnly: true, warningsMode: false }
  const cats: BuildCategory[] = []
  for (const part of raw.split(',')) {
    const clean = part.trim() as BuildCategory
    if (VALID_BUILD_CATS.has(clean) && !cats.includes(clean)) cats.push(clean)
  }
  return { categories: cats, favOnly: false, warningsMode: false }
}

export function serializeCategoryHash(
  categories: BuildCategory[],
  favOnly: boolean,
  warningsMode: boolean,
): string | null {
  if (warningsMode) return 'trap'
  if (categories.length) return categories.join(',')
  if (favOnly) return 'fav'
  return null
}
