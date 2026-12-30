<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import type { Messages } from '../i18n/messages'
import type { BuildPack } from '../types/atlas'
import { filterPacksByQuery, groupPacksSorted } from '../utils/packSearch'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  packs: BuildPack[]
  modelValue: string
  m: Messages
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', id: string): void
  (e: 'openChange', open: boolean): void
}>()

const rootEl = ref<HTMLElement | null>(null)
const searchInputEl = ref<HTMLInputElement | null>(null)
const open = ref(false)
const query = ref('')
let pushedMobileHistory = false
let suppressNextPop = false

const totalBuilds = computed(() =>
  props.packs.reduce((sum, p) => sum + (p.builds?.length ?? p.buildCount ?? 0), 0),
)

const selectedPack = computed(() =>
  props.modelValue === 'all' ? null : props.packs.find((p) => p.id === props.modelValue) || null,
)

const filtered = computed(() => filterPacksByQuery(props.packs, query.value))
const grouped = computed(() => groupPacksSorted(filtered.value))
const showAllOption = computed(() => {
  const q = query.value.trim().toLowerCase()
  return !q || props.m.packAll.toLowerCase().includes(q)
})

function isMobileWidth(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches
}

function packCountOf(p: BuildPack): number {
  return p.builds?.length ?? p.buildCount ?? 0
}

function openPicker() {
  if (open.value) return
  open.value = true
  query.value = ''
  if (isMobileWidth()) {
    history.pushState({ ...(history.state || {}), atlasPackPicker: true }, '', window.location.href)
    pushedMobileHistory = true
  }
  emit('openChange', true)
  if (!isMobileWidth()) {
    void nextTick(() => searchInputEl.value?.focus())
  }
}

function closePicker(fromPopstate = false) {
  if (!open.value) return
  open.value = false
  query.value = ''
  emit('openChange', false)
  if (fromPopstate) {
    pushedMobileHistory = false
    return
  }
  if (pushedMobileHistory && typeof window !== 'undefined') {
    pushedMobileHistory = false
    suppressNextPop = true
    history.back()
  }
}

function togglePicker() {
  if (open.value) closePicker(false)
  else openPicker()
}

function selectPack(id: string) {
  emit('update:modelValue', id)
  closePicker(false)
}

function onSearchKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    ev.stopPropagation()
    closePicker(false)
  } else if (ev.key === 'Enter') {
    ev.preventDefault()
    const first = grouped.value.classes[0] || grouped.value.topics[0]
    if (first) selectPack(first.id)
    else if (showAllOption.value) selectPack('all')
  }
}

function onDocClick(ev: MouseEvent) {
  if (!open.value) return
  if (!(ev.target instanceof Node)) return
  if (!rootEl.value?.contains(ev.target)) {
    closePicker(false)
  }
}

function onDocKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && open.value) {
    closePicker(false)
  }
}

function consumePopIfHandled(): boolean {
  if (suppressNextPop) {
    suppressNextPop = false
    return true
  }
  if (open.value) {
    closePicker(true)
    return true
  }
  return false
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onDocKeydown)
}

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', onDocClick)
    document.removeEventListener('keydown', onDocKeydown)
  }
})

defineExpose({
  close: () => closePicker(false),
  consumePopIfHandled,
  isOpen: () => open.value,
})
</script>

<template>
  <div ref="rootEl" class="pack-picker" :class="{ open }">
    <div class="pack-picker-trigger-wrap">
      <button
        type="button"
        class="sel pack-picker-trigger"
        :class="{ active: modelValue !== 'all' }"
        :aria-expanded="open"
        aria-haspopup="listbox"
        @click.stop="togglePicker"
      >
        <span class="pack-picker-label">
          {{ selectedPack ? selectedPack.title : m.packAll }}
        </span>
        <UiIcon name="action:chevron-down" />
      </button>
      <button
        v-if="modelValue !== 'all'"
        type="button"
        class="pack-picker-clear"
        :title="m.packClearTitle"
        :aria-label="m.packClearTitle"
        @click.stop="selectPack('all')"
      >
        ×
      </button>
    </div>

    <div v-if="open" class="pack-picker-panel" role="listbox" @click.stop>
      <div class="pack-picker-search-wrap">
        <input
          ref="searchInputEl"
          v-model="query"
          type="search"
          class="search-input pack-picker-search"
          :placeholder="m.packSearchPlaceholder"
          @keydown="onSearchKeydown"
        />
      </div>

      <div class="pack-picker-list">
        <button
          v-if="showAllOption"
          type="button"
          class="pack-picker-item"
          :class="{ active: modelValue === 'all' }"
          role="option"
          :aria-selected="modelValue === 'all'"
          @click="selectPack('all')"
        >
          <span class="pack-picker-item-title">{{ m.packAll }}</span>
          <span class="pack-picker-count">{{ totalBuilds }}</span>
        </button>

        <template v-if="grouped.classes.length">
          <div class="pack-picker-group">{{ m.packGroupClasses }}</div>
          <button
            v-for="p in grouped.classes"
            :key="p.id"
            type="button"
            class="pack-picker-item"
            :class="{ active: modelValue === p.id }"
            role="option"
            :aria-selected="modelValue === p.id"
            @click="selectPack(p.id)"
          >
            <span class="pack-picker-item-title">{{ p.title }}</span>
            <span class="pack-picker-count">{{ packCountOf(p) }}</span>
          </button>
        </template>

        <template v-if="grouped.topics.length">
          <div class="pack-picker-group">{{ m.packGroupTopics }}</div>
          <button
            v-for="p in grouped.topics"
            :key="p.id"
            type="button"
            class="pack-picker-item"
            :class="{ active: modelValue === p.id }"
            role="option"
            :aria-selected="modelValue === p.id"
            @click="selectPack(p.id)"
          >
            <span class="pack-picker-item-title">{{ p.title }}</span>
            <span class="pack-picker-count">{{ packCountOf(p) }}</span>
          </button>
        </template>

        <div v-if="!showAllOption && !grouped.classes.length && !grouped.topics.length" class="pack-picker-empty">
          {{ m.packEmpty }}
        </div>
      </div>
    </div>
  </div>
</template>
