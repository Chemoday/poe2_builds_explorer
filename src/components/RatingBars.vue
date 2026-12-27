<script setup lang="ts">
import type { BuildProfile } from '../types/atlas'
import type { Messages } from '../i18n/messages'
import { PROFILE_KEYS } from '../utils/scoring'

defineProps<{
  profile: BuildProfile
  m: Messages
}>()

function barWidth(v: number | null): string {
  if (typeof v !== 'number') return '0%'
  return `${Math.max(0, Math.min(5, v)) * 20}%`
}
</script>

<template>
  <div>
    <div v-for="k in PROFILE_KEYS" :key="k" class="bar-row">
      <label>{{ m.profileLabels[k] }}</label>
      <div class="bar-track">
        <div v-if="typeof profile[k] === 'number'" class="bar-fill" :style="{ width: barWidth(profile[k]) }"></div>
      </div>
      <b>{{ typeof profile[k] === 'number' ? `${profile[k]}/5` : '—' }}</b>
    </div>
  </div>
</template>
