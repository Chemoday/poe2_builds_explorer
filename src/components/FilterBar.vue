<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Messages } from '../i18n/messages'
import type { BuildCategory, BuildPack, CategoryMatchMode, ClassMeta, DetailFilter, SortMode } from '../types/atlas'
import UiIcon from './UiIcon.vue'
import PackPicker from './PackPicker.vue'

const props = defineProps<{
  m: Messages
  categories: BuildCategory[]
  dimCategories: BuildCategory[]
  classes: ClassMeta[]
  ascendancies: string[]
  packs: BuildPack[]
  selectedIndex: number
  totalFiltered: number
  filters: {
    categories: BuildCategory[]
    categoryMode: CategoryMatchMode
    favOnly: boolean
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
  (e: 'setCategoryMode', v: CategoryMatchMode): void
  (e: 'setClass', v: string): void
  (e: 'setAsc', v: string): void
  (e: 'setPack', v: string): void
  (e: 'setDetail', v: DetailFilter): void
  (e: 'setSort', v: SortMode): void
  (e: 'setQuery', v: string): void
  (e: 'setView', v: 'focus' | 'grid'): void
  (e: 'resetFilters'): void
  (e: 'backToList'): void
}>()

const mobileOpen = ref(false)
const packPickerRef = ref<InstanceType<typeof PackPicker> | null>(null)

watch(mobileOpen, (isOpen) => {
  if (!isOpen) packPickerRef.value?.close()
})

defineExpose({
  consumePopIfHandled: () => packPickerRef.value?.consumePopIfHandled() ?? false,
})

const activeFilterCount = computed(() => {
  let n = 0
  if (props.filters.className !== 'all') n++
  if (props.filters.ascendancy !== 'all') n++
  if (props.filters.packId !== 'all') n++
  n += props.filters.categories.length
  if (props.filters.favOnly) n++
  if (props.filters.detail !== 'all') n++
  if (props.filters.sort !== 'default') n++
  return n
})

const hasAnyFilterOrQuery = computed(() => activeFilterCount.value > 0 || props.filters.query.trim().length > 0)

const sortKeys: SortMode[] = [
  'default',
  'liked',
  'commented',
  'broken',
  'fullRequested',
  'improveRequested',
  'total',
  'clear',
  'boss',
  'surv',
  'dmg',
  'budget',
  'novelty',
  'scaling',
]

function classBtnCls(name: string, activeName: string) {
  return {
    active: activeName === name,
    [`cls-pill-${name.toLowerCase()}`]: true,
  }
}
</script>

<template>
  <nav class="controls" :class="{ 'mobile-open': mobileOpen }">
    <div class="mobile-toolbar">
      <input
        class="search-input mobile-search"
        type="search"
        :value="filters.query"
        :placeholder="m.searchPlaceholder"
        @input="emit('setQuery', ($event.target as HTMLInputElement).value)"
      />
      <button
        type="button"
        class="btn mobile-filter-toggle"
        :class="{ active: mobileOpen || activeFilterCount > 0 }"
        :aria-expanded="mobileOpen"
        aria-controls="atlas-filters-drawer"
        @click="mobileOpen = !mobileOpen"
      >
        <span>{{ m.filtersBtn }}</span>
        <span v-if="activeFilterCount > 0" class="filter-count">{{ activeFilterCount }}</span>
        <UiIcon name="action:chevron-down" />
      </button>
      <div class="mobile-view-toggle">
        <button
          type="button"
          class="btn mobile-view-btn"
          :class="{ active: filters.view === 'focus' }"
          @click="emit('setView', 'focus')"
        >
          {{ m.viewFocus }}
        </button>
        <button
          type="button"
          class="btn mobile-view-btn"
          :class="{ active: filters.view === 'grid' }"
          @click="emit('setView', 'grid')"
        >
          {{ m.viewGrid }}
        </button>
      </div>
    </div>

    <div v-if="filters.view === 'focus'" class="mobile-back-bar">
      <button type="button" class="btn btn-sm mobile-back-btn" @click="emit('backToList')">
        <span aria-hidden="true">←</span>
        <span>{{ m.backToListBtn }}</span>
      </button>
      <span v-if="totalFiltered > 0" class="mobile-back-count">
        {{ selectedIndex + 1 }}/{{ totalFiltered }}
      </span>
    </div>

    <div id="atlas-filters-drawer" class="controls-stack">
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

        <PackPicker
          v-if="packs.length > 1"
          ref="packPickerRef"
          :packs="packs"
          :model-value="filters.packId"
          :m="m"
          @update:model-value="emit('setPack', $event)"
        />

        <div class="search-wrap desktop-only-control">
          <input
            class="search-input"
            type="search"
            :value="filters.query"
            :placeholder="m.searchPlaceholder"
            @input="emit('setQuery', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <!-- Secondary row: Categories (multi-select) -> Match mode -> Detail -> Sort -> View -->
      <div class="controls-row">
        <div class="pill-group">
          <button
            class="btn"
            :class="{ active: !filters.favOnly && filters.categories.length === 0 }"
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
              active: filters.categories.includes(cat),
              'pop-btn': cat === 'popular',
              'cat-dim': !filters.categories.includes(cat) && dimCategories.includes(cat),
            }"
            :aria-pressed="filters.categories.includes(cat)"
            @click="emit('toggleCategory', cat)"
          >
            <UiIcon :name="`cat:${cat}`" />
            <span>{{ m.categories[cat] }}</span>
          </button>
          <button
            class="btn fav-btn"
            :class="{ active: filters.favOnly }"
            :aria-pressed="filters.favOnly"
            @click="emit('toggleFav')"
          >
            <UiIcon name="cat:fav" />
            <span>{{ m.favorites }}</span>
          </button>
        </div>

        <div
          v-if="filters.categories.length >= 2"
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

        <div class="spacer desktop-only-control"></div>
        <div class="pill-group desktop-only-control">
          <button class="btn" :class="{ active: filters.view === 'focus' }" @click="emit('setView', 'focus')">
            {{ m.viewFocus }}
          </button>
          <button class="btn" :class="{ active: filters.view === 'grid' }" @click="emit('setView', 'grid')">
            {{ m.viewGrid }}
          </button>
        </div>
      </div>

      <div class="mobile-drawer-actions">
        <button
          v-if="hasAnyFilterOrQuery"
          type="button"
          class="btn"
          @click="emit('resetFilters')"
        >
          {{ m.resetFilters }}
        </button>
        <div class="spacer"></div>
        <button type="button" class="btn primary" @click="mobileOpen = false">
          {{ m.filtersCloseBtn }}
        </button>
      </div>
    </div>
  </nav>
</template>
