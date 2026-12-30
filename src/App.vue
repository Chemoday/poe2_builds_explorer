<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { useAtlasStore } from './composables/useAtlasStore'
import { useTooltip } from './composables/useTooltip'
import { initAnalytics, logAtlasEvent } from './services/firebaseAnalytics'
import { getInitialBuildIdFromPage, updateDocumentSeo } from './utils/seo'
import AtlasHeader from './components/AtlasHeader.vue'
import FilterBar from './components/FilterBar.vue'
import BuildSidebar from './components/BuildSidebar.vue'
import BuildGrid from './components/BuildGrid.vue'
import BuildShowcase from './components/BuildShowcase.vue'
import EntityTooltip from './components/EntityTooltip.vue'

const store = useAtlasStore()
const tip = useTooltip()

function scrollToShowcase() {
  if (typeof window === 'undefined') return
  void nextTick(() => {
    requestAnimationFrame(() => {
      const showcaseEl = document.querySelector('.showcase') as HTMLElement | null
      if (!showcaseEl) return
      const controlsEl = document.querySelector('.controls') as HTMLElement | null
      const offset =
        controlsEl && getComputedStyle(controlsEl).position === 'sticky'
          ? Math.ceil(controlsEl.getBoundingClientRect().height) + 10
          : 10
      const top = showcaseEl.getBoundingClientRect().top + window.scrollY - offset
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
    })
  })
}

function selectBuild(id: string) {
  store.filters.selectedId = id
  tip.hide(true)
  store.pushHash()
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1080px)').matches) {
    scrollToShowcase()
  }
}

function openFromGrid(id: string) {
  store.filters.selectedId = id
  store.filters.view = 'focus'
  store.pushHash()
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1080px)').matches) {
    scrollToShowcase()
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

function stepBuild(delta: number) {
  const list = store.filteredBuilds.value
  const cur = store.selectedBuild.value
  if (!cur) return
  const idx = list.findIndex((b) => b.id === cur.id)
  const next = list[idx + delta]
  if (next) selectBuild(next.id)
}

function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    tip.hide(true)
    return
  }
  const tag = (document.activeElement as HTMLElement | null)?.tagName
  if (tag && ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return
  if (store.filters.view !== 'focus') return
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
    ev.preventDefault()
    stepBuild(1)
  } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
    ev.preventDefault()
    stepBuild(-1)
  }
}

function onGlobalClick() {
  if (tip.tipState.pinned) tip.hide(true)
}

function onHashChange() {
  store.syncFromHash()
}

watch(
  () => [
    store.filters.className,
    store.filters.ascendancy,
    store.filters.categories.join(','),
    store.filters.categoryMode,
    store.filters.favOnly,
    store.filters.detail,
    store.filters.sort,
  ],
  () => store.pushHash(),
)

let lastTrackedBuildId = ''
watch(
  () => store.selectedBuild.value,
  (build) => {
    if (!build) {
      updateDocumentSeo(null)
      return
    }
    if (getInitialBuildIdFromPage() || window.location.pathname.includes('/builds/') || window.location.hash) {
      updateDocumentSeo(build)
    }
    if (build.id === lastTrackedBuildId) return
    lastTrackedBuildId = build.id
    void logAtlasEvent('view_build', {
      build_id: build.id,
      build_kind: build.kind,
      category: build.category,
    })
  },
)

let controlsObserver: ResizeObserver | null = null

function updateControlsHeight() {
  const el = document.querySelector('.controls') as HTMLElement | null
  if (!el) return
  document.documentElement.style.setProperty('--controls-h', `${Math.ceil(el.getBoundingClientRect().height)}px`)
}

onMounted(() => {
  document.documentElement.lang = 'en'
  store.loadData()
  void initAnalytics()
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('click', onGlobalClick)
  window.addEventListener('hashchange', onHashChange)
  updateControlsHeight()
  const controlsEl = document.querySelector('.controls')
  if (controlsEl && typeof ResizeObserver !== 'undefined') {
    controlsObserver = new ResizeObserver(() => updateControlsHeight())
    controlsObserver.observe(controlsEl)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('click', onGlobalClick)
  window.removeEventListener('hashchange', onHashChange)
  controlsObserver?.disconnect()
  controlsObserver = null
})
</script>

<template>
  <div>
    <AtlasHeader
      :m="store.t.value"
      :active-stat="store.activeStat.value"
      :stats="store.stats.value"
      @stat-click="store.applyStatFilter"
    />

    <FilterBar
      :m="store.t.value"
      :categories="store.availableCategories.value"
      :dim-categories="store.dimCategories.value"
      :classes="store.availableClasses.value"
      :ascendancies="store.availableAscendancies.value"
      :packs="store.allPacks.value"
      :filters="store.filters"
      @clear-categories="store.clearCategories"
      @toggle-category="store.toggleCategoryFilter"
      @toggle-fav="store.toggleFavFilter"
      @set-category-mode="store.setCategoryMode"
      @set-class="store.setClassFilter"
      @set-asc="store.filters.ascendancy = $event"
      @set-pack="store.filters.packId = $event"
      @set-detail="store.filters.detail = $event"
      @set-sort="store.filters.sort = $event"
      @set-query="store.filters.query = $event"
      @set-view="store.filters.view = $event"
      @reset-filters="store.resetFilters()"
    />

    <main class="app">
      <div v-if="store.loading.value" class="empty">{{ store.t.value.loading }}</div>

      <div v-else-if="store.loadError.value" class="err-box">
        <b>{{ store.t.value.loadErrorTitle }}:</b> {{ store.loadError.value }}
        <div style="margin-top:6px;color:var(--txt)">{{ store.t.value.loadErrorHint }}</div>
      </div>

      <div v-else-if="!store.filteredBuilds.value.length" class="empty">
        <p>{{ store.t.value.emptyFilter }}</p>
        <button class="btn primary" @click="store.resetFilters()">{{ store.t.value.resetFilters }}</button>
      </div>

      <BuildGrid
        v-else-if="store.filters.view === 'grid'"
        :builds="store.filteredBuilds.value"
        :entities="store.entities.value"
        :fav-ids="store.favIds.value"
        :community-stats="store.communityStats.value"
        :improve-stats="store.improveStats.value"
        :sort-mode="store.filters.sort"
        :m="store.t.value"
        @open="openFromGrid"
        @toggle-fav="store.toggleFav"
      />

      <div v-else class="focus-layout">
        <BuildSidebar
          :builds="store.filteredBuilds.value"
          :selected-id="store.selectedBuild.value?.id || ''"
          :entities="store.entities.value"
          :fav-ids="store.favIds.value"
          :community-stats="store.communityStats.value"
          :improve-stats="store.improveStats.value"
          :sort-mode="store.filters.sort"
          :m="store.t.value"
          @select="selectBuild"
          @toggle-fav="store.toggleFav"
        />
        <BuildShowcase
          v-if="store.selectedBuild.value"
          :build="store.selectedBuild.value"
          :index="store.filteredBuilds.value.findIndex((b) => b.id === store.selectedBuild.value?.id)"
          :total="store.filteredBuilds.value.length"
          :entities="store.entities.value"
          :prices="store.prices.value"
          :community-stats="store.communityStats.value"
          :improve-stats="store.improveStats.value"
          :is-fav="store.favIds.value.has(store.selectedBuild.value.id)"
          :guide-tab="store.filters.guideTab"
          :sort-mode="store.filters.sort"
          :m="store.t.value"
          @prev="stepBuild(-1)"
          @next="stepBuild(1)"
          @toggle-fav="store.toggleFav(store.selectedBuild.value!.id)"
          @set-guide-tab="store.filters.guideTab = $event"
          @update-stats="store.setBuildStats"
          @update-improve-stats="store.setBuildImproveStats"
        />
      </div>
    </main>

    <EntityTooltip :entities="store.entities.value" />

    <footer class="footer">
      <span>{{ store.t.value.footerDb }}</span>
      <span class="footer-right">
        <span>{{ store.t.value.footerImg }}</span>
        <span class="footer-sep" aria-hidden="true">·</span>
        <a
          class="footer-link"
          :href="store.t.value.footerRepoUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ store.t.value.footerRepoLabel }} ↗
        </a>
      </span>
    </footer>
  </div>
</template>
