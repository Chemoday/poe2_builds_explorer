<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { EntityEntry } from '../types/atlas'
import { ddsToPoe2dbIcon } from '../utils/security'

const props = defineProps<{
  entity?: EntityEntry
  name?: string
  cls?: string
}>()

const stage = ref<0 | 1 | 2>(0)
const src = computed(() => {
  if (stage.value === 0) return ddsToPoe2dbIcon(props.entity, 'webp')
  if (stage.value === 1) return ddsToPoe2dbIcon(props.entity, 'png')
  return null
})

watch(
  () => props.entity?.dds,
  () => {
    stage.value = 0
  },
)

function onError() {
  stage.value = stage.value === 0 ? 1 : 2
}

const glyph = computed(() => {
  const s = `${props.entity?.slot ?? ''} ${props.entity?.kind ?? ''} ${props.entity?.name ?? props.name ?? ''}`.toLowerCase()
  if (s.includes('bow') || s.includes('quiver')) return 'M5 19c2-7 7-12 14-14M5 19L19 5M9 15l-4 4'
  if (s.includes('spear')) return 'M4 20L19 5M14 5h5v5'
  if (s.includes('staff')) return 'M5 20L15 10M17.5 6.5m-2.8 0a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0'
  if (s.includes('wand') || s.includes('sceptre')) return 'M5 19L15 9M15 4v3M18 7h-3'
  if (s.includes('focus') || s.includes('shield')) return 'M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z'
  if (s.includes('gem') || s.includes('support') || s.includes('lineage')) return 'M12 3l8 9-8 9-8-9 8-9z'
  if (s.includes('keystone') || s.includes('notable') || s.includes('ascendancy')) return 'M12 3l2.6 5.4 6 .8-4.3 4.2 1 6L12 16.6 6.7 19.4l1-6-4.3-4.2 6-.8L12 3z'
  return 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0 -16zM12 8v8M8 12h8'
})
</script>

<template>
  <span class="ico-wrap" :class="cls || 'mini-ico'" :title="entity?.name || name">
    <img
      v-if="src"
      :src="src"
      :alt="entity?.name || name || ''"
      loading="lazy"
      referrerpolicy="no-referrer"
      @error="onError"
    />
    <svg v-else viewBox="0 0 24 24" aria-hidden="true">
      <path :d="glyph" />
    </svg>
  </span>
</template>
