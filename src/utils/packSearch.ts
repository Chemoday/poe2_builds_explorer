import type { BuildPack } from '../types/atlas'

export interface GroupedPacks {
  classes: BuildPack[]
  topics: BuildPack[]
}

export function isTopicPack(pack: Pick<BuildPack, 'id'>): boolean {
  return pack.id.startsWith('theme-')
}

export function filterPacksByQuery(packs: BuildPack[], query: string): BuildPack[] {
  const q = query.trim().toLowerCase()
  if (!q) return packs
  return packs.filter((p) => {
    const hay = `${p.title} ${p.id} ${p.description || ''}`.toLowerCase()
    return hay.includes(q)
  })
}

export function groupPacksSorted(packs: BuildPack[]): GroupedPacks {
  const classes: BuildPack[] = []
  const topics: BuildPack[] = []
  for (const p of packs) {
    if (isTopicPack(p)) topics.push(p)
    else classes.push(p)
  }
  const byTitle = (a: BuildPack, b: BuildPack) => a.title.localeCompare(b.title)
  classes.sort(byTitle)
  topics.sort(byTitle)
  return { classes, topics }
}
