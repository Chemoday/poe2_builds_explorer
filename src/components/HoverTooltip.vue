<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    title?: string
    body?: string
    lines?: string[]
    maxWidth?: number
  }>(),
  {
    maxWidth: 300,
  },
)

const triggerEl = ref<HTMLElement | null>(null)
const popEl = ref<HTMLElement | null>(null)
const open = ref(false)
const pos = ref({ left: 12, top: 12 })

function clampPosition() {
  if (typeof window === 'undefined' || !triggerEl.value) return
  const rect = triggerEl.value.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const popW = popEl.value?.offsetWidth || props.maxWidth
  const popH = popEl.value?.offsetHeight || 140
  let left = rect.left
  if (left + popW > vw - 12) left = Math.max(12, vw - popW - 12)
  if (left < 12) left = 12
  let top = rect.bottom + 8
  if (top + popH > vh - 12) {
    top = Math.max(12, rect.top - popH - 8)
  }
  pos.value = { left, top }
}

async function show() {
  open.value = true
  await nextTick()
  clampPosition()
}

function hide() {
  open.value = false
}

function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') hide()
}

function onScroll() {
  if (open.value) hide()
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', hide)
}

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', hide)
  }
})
</script>

<template>
  <span
    ref="triggerEl"
    class="hover-tip-trigger"
    tabindex="0"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown="onKeydown"
  >
    <slot />
    <Teleport to="body">
      <div
        v-if="open"
        ref="popEl"
        class="hover-tip-popover"
        role="tooltip"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px`, maxWidth: `${maxWidth}px` }"
      >
        <div v-if="title" class="hover-tip-title">{{ title }}</div>
        <p v-if="body" class="hover-tip-body">{{ body }}</p>
        <ul v-if="lines?.length" class="hover-tip-lines">
          <li v-for="(ln, i) in lines" :key="i">{{ ln }}</li>
        </ul>
      </div>
    </Teleport>
  </span>
</template>
