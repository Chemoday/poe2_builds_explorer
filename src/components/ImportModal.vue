<script setup lang="ts">
import { ref } from 'vue'
import type { Messages } from '../i18n/messages'
import type { BuildPack } from '../types/atlas'
import { validateImportedPack } from '../utils/security'

const props = defineProps<{
  m: Messages
  importedPacks: BuildPack[]
  onImport: (pack: BuildPack) => string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'removePack', packId: string): void
}>()

const rawText = ref('')
const errorMsg = ref('')
const okMsg = ref('')

function onFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  file.text().then((txt) => {
    rawText.value = txt
  })
}

function submit() {
  errorMsg.value = ''
  okMsg.value = ''
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText.value)
  } catch (err) {
    errorMsg.value = `${err instanceof Error ? err.message : String(err)}`
    return
  }
  const { pack, error } = validateImportedPack(parsed)
  if (!pack || error) {
    errorMsg.value = error || 'Unknown validation error'
    return
  }
  const saveErr = props.onImport(pack)
  if (saveErr) {
    errorMsg.value = saveErr
    return
  }
  okMsg.value = `${pack.title} (${pack.builds.length})`
  rawText.value = ''
}

function exportPack(pack: BuildPack) {
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${pack.id}.json`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal">
      <h2>{{ m.importTitle }}</h2>
      <p style="font-size:12.5px;color:var(--muted);margin-top:0">{{ m.importHint }}</p>
      <div style="margin-bottom:10px">
        <label class="btn">
          {{ m.importFileLabel }}
          <input type="file" accept=".json,application/json" style="display:none" @change="onFileChange" />
        </label>
      </div>
      <textarea v-model="rawText" :placeholder="m.importPastePlaceholder"></textarea>
      <div v-if="errorMsg" class="err-box">{{ m.importError }} {{ errorMsg }}</div>
      <div v-if="okMsg" class="ok-box">{{ m.importSuccess }} {{ okMsg }}</div>
      <div class="modal-row">
        <button class="btn" @click="emit('close')">{{ m.importCancel }}</button>
        <button class="btn primary" @click="submit">{{ m.importApply }}</button>
      </div>

      <div v-if="importedPacks.length" style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px">
        <div style="font-size:12px;color:var(--gold);margin-bottom:8px;text-transform:uppercase">
          {{ m.importedPacksTitle }}
        </div>
        <div v-for="p in importedPacks" :key="p.id" class="price-row">
          <span><b>{{ p.title }}</b> ({{ p.builds.length }})</span>
          <span style="display:flex;gap:6px">
            <button class="btn" @click="exportPack(p)">{{ m.exportPack }}</button>
            <button class="btn danger" @click="emit('removePack', p.id)">{{ m.removePack }}</button>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
