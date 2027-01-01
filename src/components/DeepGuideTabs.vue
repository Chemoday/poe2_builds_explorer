<script setup lang="ts">
import type { Messages } from '../i18n/messages'
import type { DeepGuide, EntityEntry, GuideTab } from '../types/atlas'
import type { DisplayReferenceLink } from '../utils/referenceLinks'
import RichText from './RichText.vue'
import UiIcon from './UiIcon.vue'

defineProps<{
  guide: DeepGuide
  tab: GuideTab
  entities: Record<string, EntityEntry>
  pobLinks?: DisplayReferenceLink[]
  pobCodePath?: string | null
  buildFileDownload?: { href: string; filename: string } | null
  m: Messages
}>()

const emit = defineEmits<{
  (e: 'setTab', tab: GuideTab): void
}>()

const tabOrder: GuideTab[] = ['overview', 'skills', 'gear', 'tree', 'prog', 'dont']
</script>

<template>
  <div>
    <div class="dg-tabs">
      <button
        v-for="tk in tabOrder"
        :key="tk"
        class="dg-tab"
        :class="{ active: tab === tk }"
        @click="emit('setTab', tk)"
      >
        {{ m.guideTabs[tk] }}
      </button>
    </div>

    <div v-if="tab === 'skills'" class="dg-panel">
      <div v-for="(sk, i) in guide.skills" :key="i" class="dg-card">
        <div class="dg-role">{{ sk.role }}</div>
        <div class="dg-name">{{ sk.name }}</div>
        <div v-if="sk.meta" class="dg-meta"><RichText :text="sk.meta" :entities="entities" /></div>
        <div v-if="sk.coreGems.length" class="dg-link-row">
          <span class="dg-link-lbl">{{ m.coreGems }}</span>
          <RichText v-for="g in sk.coreGems" :key="g" :text="`[[${g}]]`" :entities="entities" />
        </div>
        <div v-if="sk.altGems.length" class="dg-link-row">
          <span class="dg-link-lbl">{{ m.altGems }}</span>
          <RichText v-for="g in sk.altGems" :key="g" :text="`[[${g}]]`" :entities="entities" />
        </div>
        <p v-if="sk.notes" class="dg-note"><RichText :text="sk.notes" :entities="entities" /></p>
      </div>
    </div>

    <div v-else-if="tab === 'gear'" class="dg-panel">
      <div v-for="(g, i) in guide.gear" :key="i" class="dg-card">
        <div class="dg-role">{{ g.slot }} · {{ g.tier }}</div>
        <div class="dg-name"><RichText :text="g.choice" :entities="entities" /></div>
        <div v-if="g.alt" class="dg-meta"><b>{{ m.altLabel }}</b> <RichText :text="g.alt" :entities="entities" /></div>
        <p v-if="g.notes" class="dg-note"><RichText :text="g.notes" :entities="entities" /></p>
      </div>
    </div>

    <div v-else-if="tab === 'tree'" class="dg-panel">
      <div class="dg-card dg-pob-card">
        <div class="dg-role">{{ m.pobTreeSectionTitle }}</div>
        <div v-if="(pobLinks && pobLinks.length) || buildFileDownload" class="dg-pob-actions">
          <a
            v-if="buildFileDownload"
            :href="buildFileDownload.href"
            :download="buildFileDownload.filename"
            class="btn btn-sm ref-pob-btn"
            :title="m.downloadBuildTitle"
          >
            <UiIcon name="action:download" />
            <span>{{ m.downloadBuildBtn }}</span>
          </a>
          <a
            v-for="ln in pobLinks"
            :key="ln.safeUrl"
            :href="ln.safeUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="ref-pill ref-pob"
          >
            {{ ln.displayLabel }} ↗
          </a>
        </div>
        <p v-else class="dg-note dg-pob-empty">{{ m.pobTreeMissing }}</p>
        <div v-if="pobCodePath" class="dg-pob-path">
          <span>{{ m.pobLocalCodeLabel }}</span> <code>{{ pobCodePath }}</code>
        </div>
      </div>

      <div v-for="(st, i) in guide.treeStages" :key="i" class="dg-card">
        <div class="dg-name">{{ st.stage }}</div>
        <div v-if="st.goal" class="dg-meta"><RichText :text="st.goal" :entities="entities" /></div>
        <div v-for="(n, ni) in st.nodes" :key="ni" class="dg-tree-node">
          <div>
            <RichText :text="`[[${n.name}]]`" :entities="entities" />
            <span v-if="n.distance" class="dg-dist">{{ n.distance }}</span>
          </div>
          <div v-if="n.note" class="dg-note" style="font-size:12px"><RichText :text="n.note" :entities="entities" /></div>
        </div>
      </div>
    </div>

    <div v-else-if="tab === 'prog'" class="dg-panel">
      <div v-for="(pr, i) in guide.progression" :key="i" class="dg-prog-step">
        <div class="dg-prog-lv">{{ pr.tier }}</div>
        <div>
          <div class="dg-note" style="margin:0"><RichText :text="pr.items" :entities="entities" /></div>
          <div v-if="pr.result" class="dg-prog-result">→ <RichText :text="pr.result" :entities="entities" /></div>
        </div>
      </div>
    </div>

    <div v-else-if="tab === 'dont'" class="dg-dont dg-panel">
      <ul>
        <li v-for="(d, i) in guide.dontTake" :key="i"><RichText :text="d" :entities="entities" /></li>
      </ul>
    </div>
  </div>
</template>
