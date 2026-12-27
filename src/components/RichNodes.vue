<script setup lang="ts">
import type { EntityEntry } from '../types/atlas'
import type { RichSegment } from '../utils/richText'
import { useTooltip } from '../composables/useTooltip'

defineOptions({ name: 'RichNodes' })

const props = defineProps<{
  segments: RichSegment[]
  entities: Record<string, EntityEntry>
}>()

const tip = useTooltip()

function tokenKind(key: string): string {
  return props.entities[key]?.kind || 'keyword'
}

function tokenLabel(key: string): string {
  return props.entities[key]?.name || key
}
</script>

<template>
  <template v-for="(seg, idx) in segments" :key="idx">
    <template v-if="seg.type === 'text'">{{ seg.value }}</template>
    <strong v-else-if="seg.type === 'bold'">
      <RichNodes v-if="seg.children" :segments="seg.children" :entities="entities" />
      <template v-else>{{ seg.value }}</template>
    </strong>
    <em v-else-if="seg.type === 'italic'">
      <RichNodes v-if="seg.children" :segments="seg.children" :entities="entities" />
      <template v-else>{{ seg.value }}</template>
    </em>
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
</template>
