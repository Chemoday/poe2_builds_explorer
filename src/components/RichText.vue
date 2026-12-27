<script setup lang="ts">
import { computed } from 'vue'
import type { EntityEntry } from '../types/atlas'
import { parseRichText } from '../utils/richText'
import { useTooltip } from '../composables/useTooltip'

const props = defineProps<{
  text?: string | null
  entities: Record<string, EntityEntry>
}>()

const tip = useTooltip()
const segments = computed(() => parseRichText(props.text))

function tokenKind(key: string): string {
  return props.entities[key]?.kind || 'keyword'
}

function tokenLabel(key: string): string {
  return props.entities[key]?.name || key
}
</script>

<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <template v-if="seg.type === 'text'">{{ seg.value }}</template>
      <strong v-else-if="seg.type === 'bold'">{{ seg.value }}</strong>
      <em v-else-if="seg.type === 'italic'">{{ seg.value }}</em>
      <code v-else-if="seg.type === 'code'">{{ seg.value }}</code>
      <span
        v-else-if="seg.type === 'entity'"
        class="ent-tok"
        :class="`tok-${tokenKind(seg.key)}`"
        tabindex="0"
        @mouseenter="tip.show(seg.key, $event, false)"
        @mousemove="tip.move($event)"
        @mouseleave="tip.hide(false)"
        @focus="tip.show(seg.key, $event, false)"
        @blur="tip.hide(false)"
        @click.stop="tip.show(seg.key, $event, true)"
      >{{ tokenLabel(seg.key) }}</span>
    </template>
  </span>
</template>
