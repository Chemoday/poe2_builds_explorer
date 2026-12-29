<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import type { BuildCategory, BuildPack, CategoryMatchMode, ClassMeta, DetailFilter, SortMode } from '../types/atlas'
import UiIcon from './UiIcon.vue'

defineProps<{
  m: Messages
  categories: BuildCategory[]
  dimCategories: BuildCategory[]
  warningsCount: number
  classes: ClassMeta[]
  ascendancies: string[]
  packs: BuildPack[]
  filters: {
    categories: BuildCategory[]
    categoryMode: CategoryMatchMode
    favOnly: boolean
    warningsMode: boolean
    className: string
    ascendancy: string
    packId: string
    detail: DetailFilter
    sort: SortMode
    query: string
    view: 'focus' | 'grid'
  }
}>()

const emit = defineEmits<{
  (e: 'clearCategories'): void
  (e: 'toggleCategory', v: BuildCategory): void
  (e: 'toggleFav'): void
  (e: 'setWarnings', v: boolean): void
  (e: 'setCategoryMode', v: CategoryMatchMode): void
  (e: 'setClass', v: string): void
  (e: 'setAsc', v: string): void
  (e: 'setPack', v: string): void
  (e: 'setDetail', v: DetailFilter): void
  (e: 'setSort', v: SortMode): void
  (e: 'setQuery', v: string): void
  (e: 'setView', v: 'focus' | 'grid'): void
}>()

const sortKeys: SortMode[] = [
  'default',
  'liked',
  'commented',
  'broken',
  'total',
  'clear',
  'boss',
  'surv',
  'dmg',
  'budget',
  'novelty',
]

function classBtnCls(name: string, activeName: string) {
  return {
    active: activeName === name,
    [`cls-pill-${name.toLowerCase()}`]: true,
  }
}
</script>

<template>
  <nav class="controls">
    <div class="controls-stack">
      <!-- Primary row: Class -> Ascendancy -> Pack -> Search -->
      <div class="controls-row">
        <div class="pill-group">
          <button class="btn" :class="{ active: filters.className === 'all' }" @click="emit('setClass', 'all')">
            <UiIcon name="cls:all" />
            <span>{{ m.classAll }}</span>
          </button>
          <button
            v-for="c in classes"
            :key="c.name"
            class="btn"
            :class="classBtnCls(c.name, filters.className)"
            @click="emit('setClass', c.name)"
          >
            <UiIcon :name="`cls:${c.name}`" />
            <span>{{ c.name }}</span>
          </button>
        </div>

        <select class="sel" :value="filters.ascendancy" @change="emit('setAsc', ($event.target as HTMLSelectElement).value)">
          <option value="all">{{ m.ascAll }}</option>
          <option v-for="a in ascendancies" :key="a" :value="a">{{ a }}</option>
        </select>

        <select v-if="packs.length > 1" class="sel" :value="filters.packId" @change="emit('setPack', ($event.target as HTMLSelectElement).value)">
          <option value="all">{{ m.packAll }}</option>
          <option v-for="p in packs" :key="p.id" :value="p.id">{{ p.title }}</option>
        </select>

        <div class="search-wrap">
          <input
            class="search-input"
            type="search"
            :value="filters.query"
            :placeholder="m.searchPlaceholder"
            @input="emit('setQuery', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <!-- Secondary row: Categories (multi-select) -> Match mode -> Warnings (separate) -> Detail -> Sort -> View -->
      <div class="controls-row">
        <div class="pill-group">
          <button
            class="btn"
            :class="{ active: !filters.warningsMode && !filters.favOnly && filters.categories.length === 0 }"
            @click="emit('clearCategories')"
          >
            <UiIcon name="cat:all" />
            <span>{{ m.all }}</span>
          </button>
          <button
            v-for="cat in categories"
            :key="cat"
            class="btn"
            :class="{
              active: !filters.warningsMode && filters.categories.includes(cat),
              'pop-btn': cat === 'popular',
              'cat-dim': !filters.warningsMode && !filters.categories.includes(cat) && dimCategories.includes(cat),
            }"
            :aria-pressed="!filters.warningsMode && filters.categories.includes(cat)"
            @click="emit('toggleCategory', cat)"
          >
            <UiIcon :name="`cat:${cat}`" />
            <span>{{ m.categories[cat] }}</span>
          </button>
          <button
            class="btn fav-btn"
            :class="{ active: !filters.warningsMode && filters.favOnly }"
            :aria-pressed="!filters.warningsMode && filters.favOnly"
            @click="emit('toggleFav')"
          >
            <UiIcon name="cat:fav" />
            <span>{{ m.favorites }}</span>
          </button>
        </div>

        <div
          v-if="!filters.warningsMode && filters.categories.length >= 2"
          class="pill-group mode-toggle"
          :title="m.matchModeTitle"
        >
          <button
            class="btn btn-sm"
            :class="{ active: filters.categoryMode === 'and' }"
            :aria-pressed="filters.categoryMode === 'and'"
            @click="emit('setCategoryMode', 'and')"
          >
            {{ m.matchAll }}
          </button>
          <button
            class="btn btn-sm"
            :class="{ active: filters.categoryMode === 'or' }"
            :aria-pressed="filters.categoryMode === 'or'"
            @click="emit('setCategoryMode', 'or')"
          >
            {{ m.matchAny }}
          </button>
        </div>

        <span v-if="warningsCount > 0" class="pill-sep" aria-hidden="true"></span>
        <button
          v-if="warningsCount > 0"
          class="btn trap-btn"
          :class="{ active: filters.warningsMode }"
          :aria-pressed="filters.warningsMode"
          @click="emit('setWarnings', !filters.warningsMode)"
        >
          <UiIcon name="cat:trap" />
          <span>{{ m.statsTraps }} ({{ warningsCount }})</span>
        </button>

        <select class="sel" :value="filters.detail" @change="emit('setDetail', ($event.target as HTMLSelectElement).value as DetailFilter)">
          <option value="all">{{ m.detailAll }}</option>
          <option value="full">{{ m.detailFull }}</option>
          <option value="partial">{{ m.detailPartial }}</option>
          <option value="brief">{{ m.detailBrief }}</option>
          <option value="incomplete">{{ m.detailIncomplete }}</option>
        </select>

        <select class="sel" :value="filters.sort" @change="emit('setSort', ($event.target as HTMLSelectElement).value as SortMode)">
          <option v-for="sk in sortKeys" :key="sk" :value="sk">{{ m.sortModes[sk] }}</option>
        </select>

        <div class="spacer"></div>
        <div class="pill-group">
          <button class="btn" :class="{ active: filters.view === 'focus' }" @click="emit('setView', 'focus')">
            {{ m.viewFocus }}
          </button>
          <button class="btn" :class="{ active: filters.view === 'grid' }" @click="emit('setView', 'grid')">
            {{ m.viewGrid }}
          </button>
        </div>
      </div>
    </div>
  </nav>
</template>
