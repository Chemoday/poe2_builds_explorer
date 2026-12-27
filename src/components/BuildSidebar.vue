<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import { detailBadgeLabel } from '../i18n/messages'
import type { BuildCard, EntityEntry, SortMode } from '../types/atlas'
import { shortAscendancy } from '../utils/ascendancy'
import { scoreOf } from '../utils/scoring'
import EntityIcon from './EntityIcon.vue'

const props = defineProps<{
  builds: BuildCard[]
  selectedId: string
  entities: Record<string, EntityEntry>
  favIds: Set<string>
  sortMode: SortMode
  m: Messages
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'toggleFav', id: string): void
}>()

function classBadgeClass(cls: string): string {
  return `b-cls-${cls.toLowerCase()}`
}

function scoreLabel(b: BuildCard): string {
  if (props.sortMode === 'default') return ''
  const v = scoreOf(b, props.sortMode)
  if (v === null) return '—'
  return props.sortMode === 'total' ? `★ ${v.toFixed(1)}` : `${v}/5`
}
</script>

<template>
  <aside class="sidebar">
    <div
      v-for="b in builds"
      :key="b.id"
      class="nav-card"
      :class="{
        active: b.id === selectedId,
        'is-popular': b.category === 'popular',
        'is-trap': b.kind === 'trap',
      }"
      @click="emit('select', b.id)"
    >
      <div class="nav-top">
        <div class="nav-meta">
          <span class="badge b-round">{{ b.kind === 'trap' ? '⚠' : b.legacyId ? `#${b.legacyId}` : '•' }}</span>
          <span v-if="sortMode !== 'default'" class="sort-badge">{{ scoreLabel(b) }}</span>
          <span class="badge" :class="`b-${b.category}`">{{ m.categories[b.category] }}</span>
          <span class="badge" :class="`b-detail-${b.detailLevel === 'note' ? 'brief' : b.detailLevel}`">
            {{ detailBadgeLabel(b.detailLevel, b.missingSections.length, m) }}
          </span>
          <span v-if="b.isNewPatch" class="badge b-new">1.0</span>
        </div>
        <button class="star-btn" :class="{ on: favIds.has(b.id) }" @click.stop="emit('toggleFav', b.id)">
          {{ favIds.has(b.id) ? '★' : '☆' }}
        </button>
      </div>
      <div class="nav-title">{{ b.title }}</div>
      <div class="nav-short">{{ b.short }}</div>
      <div class="nav-icons">
        <EntityIcon
          v-for="ico in b.primaryIcons.slice(0, 4)"
          :key="ico"
          :entity="entities[ico]"
          :name="ico"
          cls="mini-ico"
        />
        <span style="margin-left:auto;display:flex;gap:3px;flex-wrap:wrap">
          <span v-for="c in b.classes" :key="c" class="badge b-cls" :class="classBadgeClass(c)">{{ c }}</span>
        </span>
      </div>
      <div v-if="b.ascendancies.length" class="nav-asc">
        <span v-for="a in b.ascendancies.slice(0, 2)" :key="a" class="badge b-round" :title="a">
          {{ shortAscendancy(a) }}
        </span>
        <span
          v-if="b.ascendancies.length > 2"
          class="badge b-round"
          :title="b.ascendancies.slice(2).join(', ')"
        >
          +{{ b.ascendancies.length - 2 }}
        </span>
      </div>
    </div>
  </aside>
</template>
