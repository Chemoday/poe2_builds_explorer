<script setup lang="ts">
import { computed } from 'vue'
import type { EntityEntry } from '../types/atlas'
import { parseRichText } from '../utils/richText'
import RichNodes from './RichNodes.vue'

const props = defineProps<{
  text?: string | null
  entities: Record<string, EntityEntry>
}>()

const segments = computed(() => parseRichText(props.text))
</script>

<template>
  <span>
    <RichNodes :segments="segments" :entities="entities" />
  </span>
</template>
