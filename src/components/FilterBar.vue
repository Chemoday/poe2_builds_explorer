<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import type { BuildCategory, BuildPack, ClassMeta, DetailFilter, SortMode } from '../types/atlas'

defineProps<{
  m: Messages
  categories: BuildCategory[]
  classes: ClassMeta[]
  ascendancies: string[]
  packs: BuildPack[]
  filters: {
    category: 'all' | 'fav' | BuildCategory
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
  (e: 'setCategory', v: 'all' | 'fav' | BuildCategory): void
  (e: 'setClass', v: string): void
  (e: 'setAsc', v: string): void
  (e: 'setPack', v: string): void
  (e: 'setDetail', v: DetailFilter): void
  (e: 'setSort', v: SortMode): void
  (e: 'setQuery', v: string): void
  (e: 'setView', v: 'focus' | 'grid'): void
}>()

const sortKeys: SortMode[] = ['default', 'total', 'clear', 'boss', 'surv', 'dmg', 'budget', 'novelty']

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
            {{ m.classAll }}
          </button>
          <button
            v-for="c in classes"
            :key="c.name"
            class="btn"
            :class="classBtnCls(c.name, filters.className)"
            @click="emit('setClass', c.name)"
          >
            {{ c.name }}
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

      <!-- Secondary row: Categories -> Detail -> Sort -> View -->
      <div class="controls-row">
        <div class="pill-group">
          <button class="btn" :class="{ active: filters.category === 'all' }" @click="emit('setCategory', 'all')">
            {{ m.all }}
          </button>
          <button
            v-for="cat in categories"
            :key="cat"
            class="btn"
            :class="{
              active: filters.category === cat,
              'pop-btn': cat === 'popular',
              'trap-btn': cat === 'trap',
            }"
            @click="emit('setCategory', cat)"
          >
            {{ m.categories[cat] }}
          </button>
          <button class="btn fav-btn" :class="{ active: filters.category === 'fav' }" @click="emit('setCategory', 'fav')">
            {{ m.favorites }}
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
