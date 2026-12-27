<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import type { Locale } from '../types/atlas'

defineProps<{
  m: Messages
  locale: Locale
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
}>()
</script>

<template>
  <header class="hero">
    <div class="hero-inner">
      <div>
        <div class="kicker">{{ m.kicker }}</div>
        <h1>{{ m.title }}</h1>
        <p class="hero-sub">{{ m.subtitle }}</p>
      </div>
      <div class="hero-actions">
        <div class="hero-btns">
          <div class="pill-group">
            <button class="btn" :class="{ active: locale === 'en' }" @click="emit('toggleLocale', 'en')">EN</button>
            <button class="btn" :class="{ active: locale === 'ru' }" @click="emit('toggleLocale', 'ru')">RU</button>
          </div>
          <button class="btn primary" @click="emit('openImport')">{{ m.importBtn }}</button>
        </div>
        <div class="stats-row">
          <div class="stat-pill"><b>{{ stats.totalBuilds }}</b><span>{{ m.statsBuilds }}</span></div>
          <div class="stat-pill"><b style="color:var(--detail-full)">{{ stats.full }}</b><span>{{ m.statsFull }}</span></div>
          <div class="stat-pill"><b style="color:var(--detail-brief)">{{ stats.incomplete }}</b><span>{{ m.statsIncomplete }}</span></div>
          <div class="stat-pill"><b style="color:var(--trap)">{{ stats.traps }}</b><span>{{ m.statsTraps }}</span></div>
          <div class="stat-pill"><b>{{ stats.tooltips }}</b><span>{{ m.statsTooltips }}</span></div>
          <div class="stat-pill"><b style="color:var(--gold)">{{ stats.favs }}</b><span>{{ m.statsFavs }}</span></div>
        </div>
      </div>
    </div>
  </header>
</template>
