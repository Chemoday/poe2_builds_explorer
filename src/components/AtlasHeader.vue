<script setup lang="ts">
import type { Messages } from '../i18n/messages'

const props = defineProps<{
  m: Messages
  activeStat: 'all' | 'full' | 'incomplete' | 'fav' | null
  stats: {
    totalBuilds: number
    full: number
    incomplete: number
    tooltips: number
    favs: number
  }
}>()

const emit = defineEmits<{
  (e: 'statClick', target: 'all' | 'full' | 'incomplete' | 'fav'): void
}>()

function isSelected(target: 'all' | 'full' | 'incomplete' | 'fav'): boolean {
  return props.activeStat === target
}
</script>

<template>
  <header class="hero">
    <div class="hero-inner">
      <div class="hero-left">
        <div class="kicker">{{ m.kicker }}</div>
        <h1>{{ m.title }}</h1>
        <p class="hero-sub hero-sub-desktop">{{ m.subtitle }}</p>
        <p class="hero-sub hero-sub-mobile">{{ m.subtitleMobile }}</p>
      </div>
      <div class="hero-actions">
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
