<script setup lang="ts">
import type { BuildProfile } from '../types/atlas'
import type { Messages } from '../i18n/messages'
import { PROFILE_KEYS } from '../utils/scoring'
import HoverTooltip from './HoverTooltip.vue'

defineProps<{
  profile: BuildProfile
  m: Messages
  compact?: boolean
}>()

function barWidth(v: number | null): string {
  if (typeof v !== 'number') return '0%'
  return `${Math.max(0, Math.min(5, v)) * 20}%`
}
</script>

<template>
  <div :class="{ 'bar-grid-compact': compact }">
    <div v-for="k in PROFILE_KEYS" :key="k" class="bar-row" :class="{ 'bar-row-compact': compact }">
      <HoverTooltip
        :title="m.profileHints[k].title"
        :body="m.profileHints[k].summary"
        :lines="m.profileHints[k].scale"
      >
        <label class="rating-lbl-tip">{{ compact ? m.profileShortLabels[k] : m.profileLabels[k] }}</label>
      </HoverTooltip>
      <div class="bar-track">
        <div v-if="typeof profile[k] === 'number'" class="bar-fill" :style="{ width: barWidth(profile[k]) }"></div>
      </div>
      <b>{{ typeof profile[k] === 'number' ? `${profile[k]}/5` : '—' }}</b>
    </div>
  </div>
</template>
