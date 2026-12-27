<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import type { Locale } from '../types/atlas'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  m: Messages
  locale: Locale
  activeStat: 'all' | 'full' | 'incomplete' | 'trap' | 'fav' | null
  stats: {
    totalBuilds: number
    full: number
    incomplete: number
    traps: number
    tooltips: number
    favs: number
  }
}>()

const emit = defineEmits<{
  (e: 'toggleLocale', next: Locale): void
  (e: 'openImport'): void
  (e: 'statClick', target: 'all' | 'full' | 'incomplete' | 'trap' | 'fav'): void
}>()

function isSelected(target: 'all' | 'full' | 'incomplete' | 'trap' | 'fav'): boolean {
  return props.activeStat === target
}
</script>

<template>
  <header class="hero">
    <div class="hero-inner">
      <div class="hero-left">
        <div class="kicker">{{ m.kicker }}</div>
        <h1>{{ m.title }}</h1>
        <p class="hero-sub">{{ m.subtitle }}</p>
      </div>
      <div class="hero-actions">
        <div class="hero-btns">
          <button class="btn primary" @click="emit('openImport')">{{ m.importBtn }}</button>
          <div class="pill-group">
            <button class="btn" :class="{ active: locale === 'en' }" @click="emit('toggleLocale', 'en')">EN</button>
            <button class="btn" :class="{ active: locale === 'ru' }" @click="emit('toggleLocale', 'ru')">RU</button>
          </div>
        </div>
        <div class="stats-row">
          <button
            type="button"
            class="stat-pill stat-btn stat-all"
            :class="{ selected: isSelected('all') }"
            :aria-pressed="isSelected('all')"
            :data-selected="isSelected('all')"
            @click="emit('statClick', 'all')"
          >
            <b>{{ stats.totalBuilds }}</b><span>{{ m.statsBuilds }}</span>
          </button>
          <button
            type="button"
            class="stat-pill stat-btn stat-full"
            :class="{ selected: isSelected('full') }"
            :aria-pressed="isSelected('full')"
            :data-selected="isSelected('full')"
            @click="emit('statClick', 'full')"
          >
            <b style="color:var(--detail-full)">{{ stats.full }}</b><span>{{ m.statsFull }}</span>
          </button>
          <button
            type="button"
            class="stat-pill stat-btn stat-incomplete"
            :class="{ selected: isSelected('incomplete') }"
            :aria-pressed="isSelected('incomplete')"
            :data-selected="isSelected('incomplete')"
            @click="emit('statClick', 'incomplete')"
          >
            <b style="color:var(--detail-brief)">{{ stats.incomplete }}</b><span>{{ m.statsIncomplete }}</span>
          </button>
          <button
            type="button"
            class="stat-pill stat-btn stat-trap"
            :class="{ selected: isSelected('trap') }"
            :aria-pressed="isSelected('trap')"
            :data-selected="isSelected('trap')"
            @click="emit('statClick', 'trap')"
          >
            <div style="display:flex;align-items:center;gap:4px">
              <UiIcon name="cat:trap" style="color:var(--trap)" />
              <b style="color:var(--trap)">{{ stats.traps }}</b>
            </div>
            <span>{{ m.statsTraps }}</span>
          </button>
          <button
            type="button"
            class="stat-pill stat-btn stat-fav"
            :class="{ selected: isSelected('fav') }"
            :aria-pressed="isSelected('fav')"
            :data-selected="isSelected('fav')"
            @click="emit('statClick', 'fav')"
          >
            <b style="color:var(--gold)">{{ stats.favs }}</b><span>{{ m.statsFavs }}</span>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>
