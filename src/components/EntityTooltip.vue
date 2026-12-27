<script setup lang="ts">
import { computed } from 'vue'
import type { EntityEntry } from '../types/atlas'
import { useTooltip } from '../composables/useTooltip'
import { safeHttpsUrl } from '../utils/security'
import EntityIcon from './EntityIcon.vue'

const props = defineProps<{
  entities: Record<string, EntityEntry>
}>()

const { tipState, hide } = useTooltip()
const ent = computed(() => (tipState.visible ? props.entities[tipState.entityKey] : undefined))
const externalUrl = computed(() => safeHttpsUrl(ent.value?.url))
</script>

<template>
  <div
    v-if="tipState.visible && ent"
    id="tooltip"
    role="tooltip"
    :style="{ left: `${tipState.x}px`, top: `${tipState.y}px` }"
    @click.stop
  >
    <div class="tip-head">
      <EntityIcon :entity="ent" :name="ent.name" cls="hero-ico" />
      <div>
        <div class="tip-title">{{ ent.name }}</div>
        <div class="tip-sub">{{ ent.sub }}</div>
      </div>
    </div>
    <div v-if="ent.implicits?.length" class="tip-imps">
      <div v-for="(imp, i) in ent.implicits" :key="i">{{ imp }}</div>
    </div>
    <div v-if="ent.lines?.length" class="tip-lines">
      <div v-for="(ln, i) in ent.lines" :key="i">{{ ln }}</div>
    </div>
    <div v-if="ent.overrideReason" class="tip-override">
      Override ({{ ent.overrideReason }} · {{ ent.validForPatch || '1.0.0–1.0.1' }})
    </div>
    <div class="tip-foot">
      <a v-if="externalUrl" :href="externalUrl" target="_blank" rel="noopener noreferrer">poe2db ↗</a>
      <button v-if="tipState.pinned" class="btn" style="padding:2px 8px;font-size:11px" @click="hide(true)">✕</button>
    </div>
  </div>
</template>
