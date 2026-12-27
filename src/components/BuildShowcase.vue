<script setup lang="ts">
import { computed } from 'vue'
import type { Messages } from '../i18n/messages'
import { detailBadgeLabel } from '../i18n/messages'
import type { BuildCard, EntityEntry, GuideTab, PricesData, SortMode } from '../types/atlas'
import { scoreOf } from '../utils/scoring'
import { safeHttpsUrl } from '../utils/security'
import { useTooltip } from '../composables/useTooltip'
import EntityIcon from './EntityIcon.vue'
import RichText from './RichText.vue'
import RatingBars from './RatingBars.vue'
import DeepGuideTabs from './DeepGuideTabs.vue'

const props = defineProps<{
  build: BuildCard
  index: number
  total: number
  entities: Record<string, EntityEntry>
  prices: PricesData | null
  isFav: boolean
  guideTab: GuideTab
  sortMode: SortMode
  m: Messages
}>()

const emit = defineEmits<{
  (e: 'prev'): void
  (e: 'next'): void
  (e: 'toggleFav'): void
  (e: 'setGuideTab', tab: GuideTab): void
}>()

const tip = useTooltip()

const scoreText = computed(() => {
  if (props.sortMode === 'default') return ''
  const v = scoreOf(props.build, props.sortMode)
  if (v === null) return '—'
  return props.sortMode === 'total' ? `★ ${v.toFixed(1)}` : `${v}/5`
})

const safeLinks = computed(() =>
  (props.build.referenceLinks || [])
    .map((ln) => ({ ...ln, safeUrl: safeHttpsUrl(ln.url) }))
    .filter((ln): ln is { label: string; url: string; kind: 'ninja' | 'pob' | 'guide'; safeUrl: string } => Boolean(ln.safeUrl)),
)

const pricedItems = computed(() => {
  if (!props.prices) return []
  return (props.build.keyUniques || [])
    .map((name) => ({ name, info: props.prices?.items[name] }))
    .filter((x) => x.info !== undefined)
})

function classBadgeClass(cls: string): string {
  return `b-cls-${cls.toLowerCase()}`
}
</script>

<template>
  <article
    class="showcase"
    :class="{
      'is-popular': build.category === 'popular',
      'is-trap': build.kind === 'trap',
    }"
  >
    <div class="sc-head">
      <div>
        <div class="sc-meta">
          <span class="badge b-round">{{ build.kind === 'trap' ? '⚠' : build.legacyId ? `#${build.legacyId}` : '•' }}</span>
          <span v-if="sortMode !== 'default'" class="sort-badge">{{ scoreText }}</span>
          <span class="badge" :class="`b-${build.category}`">{{ m.categories[build.category] }}</span>
          <span class="badge" :class="`b-detail-${build.detailLevel === 'note' ? 'brief' : build.detailLevel}`">
            {{ detailBadgeLabel(build.detailLevel, build.missingSections.length, m) }}
          </span>
          <span v-if="build.isNewPatch" class="badge b-new">1.0</span>
          <span class="badge b-round">{{ build.round }}</span>
          <span v-for="c in build.classes" :key="c" class="badge b-cls" :class="classBadgeClass(c)">{{ c }}</span>
          <span v-for="a in build.ascendancies" :key="a" class="badge b-round">{{ a }}</span>
        </div>
        <h2 class="sc-title">{{ build.title }}</h2>
        <p class="sc-sub"><RichText :text="build.short" :entities="entities" /></p>
        <div class="provenance-line">
          <span>Patch: <b>{{ build.provenance.patchVerified }}</b></span>
          <span>{{ build.provenance.verifiedInGame ? m.verifiedInGameYes : m.verifiedInGameNo }}</span>
          <span>Updated: {{ build.provenance.updatedAt }}</span>
          <span v-if="build.provenance.pobCodePath"><code>{{ build.provenance.pobCodePath }}</code></span>
        </div>
        <div v-if="safeLinks.length" class="ref-links">
          <a
            v-for="ln in safeLinks"
            :key="ln.safeUrl"
            :href="ln.safeUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="ref-pill"
            :class="`ref-${ln.kind}`"
          >
            {{ ln.label }} ↗
          </a>
        </div>
      </div>

      <div class="sc-nav">
        <button class="btn" :disabled="index <= 0" @click="emit('prev')">←</button>
        <span style="font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums">{{ index + 1 }}/{{ total }}</span>
        <button class="btn" :disabled="index >= total - 1" @click="emit('next')">→</button>
        <button class="star-btn" :class="{ on: isFav }" style="font-size:20px" @click="emit('toggleFav')">
          {{ isFav ? '★' : '☆' }}
        </button>
      </div>
    </div>

    <div v-if="build.detailLevel === 'brief' || build.detailLevel === 'partial'" class="incomplete-banner">
      <span>{{ m.incompleteBanner }}</span>
      <span v-if="build.missingSections.length">
        <b>{{ m.missingSectionsLabel }}</b> {{ build.missingSections.join(', ') }}
      </span>
    </div>

    <DeepGuideTabs
      v-if="build.deepGuide"
      :guide="build.deepGuide"
      :tab="guideTab"
      :entities="entities"
      :m="m"
      @set-tab="emit('setGuideTab', $event)"
    />

    <template v-if="!build.deepGuide || guideTab === 'overview'">
      <div v-if="build.flow.length" class="flow">
        <div v-for="(st, i) in build.flow" :key="i" class="flow-step">
          <b><RichText :text="st[0]" :entities="entities" /></b>
          <span><RichText :text="st[1]" :entities="entities" /></span>
        </div>
      </div>

      <div class="sc-grid">
        <div>
          <div class="card-box">
            <h3>{{ m.mechanicsTitle }}</h3>
            <ul>
              <li v-for="(mech, i) in build.mechanics" :key="i">
                <RichText :text="mech" :entities="entities" />
              </li>
            </ul>
            <div v-if="build.caveats.length" class="caveat-box">
              <h4>{{ m.caveatsTitle }}</h4>
              <ul>
                <li v-for="(cav, i) in build.caveats" :key="i">
                  <RichText :text="cav" :entities="entities" />
                </li>
              </ul>
            </div>
          </div>
          <div v-if="build.statusNote" class="card-box" style="font-size:12.5px;color:var(--muted)">
            <RichText :text="build.statusNote" :entities="entities" />
          </div>
        </div>

        <div>
          <div v-if="build.kind === 'build'" class="card-box">
            <h3>{{ m.ratingsTitle }}</h3>
            <RatingBars :profile="build.profile" :m="m" />
          </div>

          <div v-if="pricedItems.length" class="card-box">
            <h3>
              {{ m.pricesTitle }}
              <span v-if="prices" style="font-weight:400;color:var(--muted);text-transform:none">
                ({{ prices.snapshotDate }} · 1d={{ prices.exPerDiv }}ex)
              </span>
            </h3>
            <div class="price-list">
              <div v-for="pi in pricedItems" :key="pi.name" class="price-row">
                <RichText :text="`[[${pi.name}]]`" :entities="entities" />
                <span class="price-val">
                  <template v-if="pi.info?.priceKind === 'missing' || pi.info?.ex === null">
                    <span style="color:var(--muted);font-weight:400">{{ m.priceNoFeed }}</span>
                  </template>
                  <template v-else-if="pi.info && pi.info.ex !== null && pi.info.ex >= 200">
                    ~{{ pi.info.div }} div ({{ pi.info.ex }} ex)
                    <span v-if="pi.info.priceKind === 'floor_random'" class="price-note">{{ m.priceFloorNote }}</span>
                  </template>
                  <template v-else-if="pi.info">
                    {{ pi.info.ex }} ex
                    <span v-if="pi.info.priceKind === 'floor_random'" class="price-note">{{ m.priceFloorNote }}</span>
                  </template>
                </span>
              </div>
            </div>
          </div>

          <div class="card-box">
            <h3>{{ m.entitiesTitle }}</h3>
            <div class="chip-list">
              <span
                v-for="name in build.entities"
                :key="name"
                class="ent-chip"
                @mouseenter="tip.show(name, $event, false)"
                @mousemove="tip.move($event)"
                @mouseleave="tip.hide(false)"
                @click.stop="tip.show(name, $event, true)"
              >
                <EntityIcon :entity="entities[name]" :name="name" cls="chip-ico" />
                <span>{{ entities[name]?.name || name }}</span>
              </span>
            </div>
          </div>

          <div v-if="build.tags.length" class="chip-list">
            <span v-for="tg in build.tags" :key="tg" class="badge b-round">{{ tg }}</span>
          </div>
        </div>
      </div>
    </template>
  </article>
</template>
