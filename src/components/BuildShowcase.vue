<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Messages } from '../i18n/messages'
import { detailBadgeLabel } from '../i18n/messages'
import type {
  BuildCard,
  BuildCommunityStats,
  BuildImproveStats,
  EntityEntry,
  GuideTab,
  ImproveReason,
  PricesData,
  SortMode,
  VoteKind,
} from '../types/atlas'
import { formatScoreLabel, scoreOf } from '../utils/scoring'
import { groupReferenceLinks } from '../utils/referenceLinks'
import { buildShareUrl, copyShareText } from '../utils/shareLink'
import { getCanonicalBuildUrl, isLocalhostRuntime } from '../utils/seo'
import {
  IMPROVE_REASONS,
  currentImproveStatsOf,
  emptyCommunityStats,
  isPermissionDeniedError,
  normalizeBuildRevision,
} from '../utils/communityStats'
import { isFirebaseConfigured } from '../config/firebase'
import {
  fetchUserGuideRequest,
  fetchUserImproveRequest,
  fetchUserVote,
  getCurrentAuthUser,
  signInWithGoogle,
  toggleBuildVote,
  toggleGuideRequest,
  toggleImproveRequest,
} from '../services/firebaseComments'
import { logAtlasEvent } from '../services/firebaseAnalytics'
import { useTooltip } from '../composables/useTooltip'
import EntityIcon from './EntityIcon.vue'
import RichText from './RichText.vue'
import RatingBars from './RatingBars.vue'
import HoverTooltip from './HoverTooltip.vue'
import DeepGuideTabs from './DeepGuideTabs.vue'
import BuildComments from './BuildComments.vue'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  build: BuildCard
  index: number
  total: number
  entities: Record<string, EntityEntry>
  prices: PricesData | null
  communityStats?: Record<string, BuildCommunityStats>
  improveStats?: Record<string, BuildImproveStats>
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
  (e: 'updateStats', buildId: string, stats: BuildCommunityStats): void
  (e: 'updateImproveStats', stats: BuildImproveStats): void
}>()

const tip = useTooltip()

const shareState = ref<'idle' | 'copied' | 'error'>('idle')
let shareTimer: ReturnType<typeof setTimeout> | null = null

function clearShareState() {
  if (shareTimer) {
    clearTimeout(shareTimer)
    shareTimer = null
  }
  shareState.value = 'idle'
}

const openMenu = ref<'live' | 'pob' | 'guide' | 'improve' | null>(null)
const linksWrapEl = ref<HTMLElement | null>(null)
const improveWrapEl = ref<HTMLElement | null>(null)

function closeMenus() {
  openMenu.value = null
}

function toggleMenu(name: 'live' | 'pob' | 'guide' | 'improve') {
  openMenu.value = openMenu.value === name ? null : name
}

function onDocClick(ev: MouseEvent) {
  if (!openMenu.value) return
  if (!(ev.target instanceof Node)) return
  const insideLinks = linksWrapEl.value?.contains(ev.target) ?? false
  const insideImprove = improveWrapEl.value?.contains(ev.target) ?? false
  if (!insideLinks && !insideImprove) {
    openMenu.value = null
  }
}

function onDocKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && openMenu.value) openMenu.value = null
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onDocKeydown)
}

watch(() => props.build.id, () => {
  clearShareState()
  closeMenus()
})
onBeforeUnmount(() => {
  clearShareState()
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', onDocClick)
    document.removeEventListener('keydown', onDocKeydown)
  }
})

async function shareBuild() {
  if (typeof window === 'undefined') return
  const url = import.meta.env.PROD
    ? getCanonicalBuildUrl(props.build.id)
    : buildShareUrl(window.location.href, props.build.id)
  const ok = await copyShareText(url)
  if (ok) {
    void logAtlasEvent('share_build', {
      build_id: props.build.id,
      build_kind: props.build.kind,
    })
  }
  if (shareTimer) clearTimeout(shareTimer)
  shareState.value = ok ? 'copied' : 'error'
  shareTimer = setTimeout(() => {
    shareState.value = 'idle'
    shareTimer = null
  }, 1800)
}

const scoreText = computed(() =>
  formatScoreLabel(props.build, props.sortMode, props.communityStats, props.improveStats),
)

const firebaseReady = isFirebaseConfigured()
const buildStats = computed<BuildCommunityStats>(
  () => props.communityStats?.[props.build.id] ?? emptyCommunityStats(),
)
const activeUid = ref<string | null>(null)
const myVote = ref<VoteKind | null>(null)
const voting = ref(false)
const voteError = ref('')

const showGuideRequestBtn = computed(
  () => props.build.detailLevel === 'brief' || props.build.detailLevel === 'partial',
)
const myGuideRequested = ref(false)
const requestingGuide = ref(false)
const guideRequestError = ref('')

async function refreshMyGuideRequest() {
  if (!firebaseReady || !activeUid.value || !showGuideRequestBtn.value) {
    myGuideRequested.value = false
    return
  }
  const targetBuildId = props.build.id
  const targetUid = activeUid.value
  try {
    const requested = await fetchUserGuideRequest(targetBuildId, targetUid)
    if (props.build.id === targetBuildId && activeUid.value === targetUid) {
      myGuideRequested.value = requested
    }
  } catch {
    // Ignore guide request fetch errors silently
  }
}

async function onToggleGuideRequest() {
  if (!firebaseReady || requestingGuide.value || !showGuideRequestBtn.value) return
  requestingGuide.value = true
  guideRequestError.value = ''
  try {
    let uid = activeUid.value
    if (!uid) {
      const existing = await getCurrentAuthUser()
      uid = existing?.uid ?? (await signInWithGoogle()).uid
      activeUid.value = uid
    }
    const res = await toggleGuideRequest(props.build.id, uid)
    myGuideRequested.value = res.requested
    emit('updateStats', props.build.id, res.stats)
    void logAtlasEvent('request_full_guide', {
      build_id: props.build.id,
      build_kind: props.build.kind,
      requested: res.requested,
    })
  } catch (err) {
    guideRequestError.value = err instanceof Error ? err.message : String(err)
  } finally {
    requestingGuide.value = false
  }
}

async function refreshMyVote() {
  if (!firebaseReady || !activeUid.value) {
    myVote.value = null
    return
  }
  const targetBuildId = props.build.id
  try {
    const v = await fetchUserVote(targetBuildId, activeUid.value)
    if (props.build.id === targetBuildId) myVote.value = v
  } catch {
    // Ignore vote fetch errors silently
  }
}

const showImproveBtn = computed(
  () => props.build.kind === 'build' && props.build.status !== 'deprecated',
)
const buildRev = computed(() => normalizeBuildRevision(props.build.revision))
const buildImproveStats = computed<BuildImproveStats>(() =>
  currentImproveStatsOf(props.improveStats, props.build),
)
const myImproveReason = ref<ImproveReason | null>(null)
const requestingImprove = ref(false)
const improveError = ref('')

async function refreshMyImproveRequest() {
  if (!firebaseReady || !activeUid.value || !showImproveBtn.value) {
    myImproveReason.value = null
    return
  }
  const targetBuildId = props.build.id
  const targetRev = buildRev.value
  const targetUid = activeUid.value
  try {
    const reason = await fetchUserImproveRequest(targetBuildId, targetRev, targetUid)
    if (
      props.build.id === targetBuildId &&
      buildRev.value === targetRev &&
      activeUid.value === targetUid
    ) {
      myImproveReason.value = reason
    }
  } catch {
    // Ignore before updated firestore.rules are published
  }
}

async function onSelectImproveReason(reason: ImproveReason) {
  if (!firebaseReady || requestingImprove.value || !showImproveBtn.value) return
  requestingImprove.value = true
  improveError.value = ''
  try {
    let uid = activeUid.value
    if (!uid) {
      const existing = await getCurrentAuthUser()
      uid = existing?.uid ?? (await signInWithGoogle()).uid
      activeUid.value = uid
    }
    const res = await toggleImproveRequest(props.build.id, buildRev.value, uid, reason)
    myImproveReason.value = res.reason
    emit('updateImproveStats', res.stats)
    void logAtlasEvent('request_improve', {
      build_id: props.build.id,
      rev: buildRev.value,
      reason: res.reason ?? 'cleared',
    })
    closeMenus()
  } catch (err) {
    improveError.value = isPermissionDeniedError(err)
      ? props.m.improveRulesPendingErr
      : err instanceof Error
        ? err.message
        : String(err)
  } finally {
    requestingImprove.value = false
  }
}

function onCommentsAuthChange(uid: string | null) {
  activeUid.value = uid
  void refreshMyVote()
  void refreshMyGuideRequest()
  void refreshMyImproveRequest()
}

async function castVote(kind: VoteKind) {
  if (!firebaseReady || voting.value) return
  voting.value = true
  voteError.value = ''
  try {
    let uid = activeUid.value
    if (!uid) {
      const existing = await getCurrentAuthUser()
      uid = existing?.uid ?? (await signInWithGoogle()).uid
      activeUid.value = uid
    }
    const res = await toggleBuildVote(props.build.id, uid, kind)
    myVote.value = res.vote
    emit('updateStats', props.build.id, res.stats)
    void logAtlasEvent('vote_build', {
      build_id: props.build.id,
      build_kind: props.build.kind,
      vote: res.vote ?? 'cleared',
    })
  } catch (err) {
    voteError.value = err instanceof Error ? err.message : String(err)
  } finally {
    voting.value = false
  }
}

watch(
  () => [props.build.id, props.build.revision],
  () => {
    voteError.value = ''
    guideRequestError.value = ''
    improveError.value = ''
    void refreshMyVote()
    void refreshMyGuideRequest()
    void refreshMyImproveRequest()
  },
)

const showLocalPobPath = computed(
  () => isLocalhostRuntime() && Boolean(props.build.provenance.pobCodePath),
)

const BUILD_FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.build$/
const buildFileDownload = computed<{ href: string; filename: string } | null>(() => {
  if (props.build.detailLevel !== 'full') return null
  const name = props.build.provenance.buildFile
  if (!name || name.includes('..') || !BUILD_FILE_RE.test(name)) return null
  return {
    href: `./data/build_files/${encodeURIComponent(name)}`,
    filename: name,
  }
})

const avgScore = computed(() => scoreOf(props.build, 'total'))

const groupedLinks = computed(() => groupReferenceLinks(props.build.referenceLinks))
const hasHeaderLinks = computed(
  () =>
    Boolean(buildFileDownload.value) ||
    groupedLinks.value.pob.length > 0 ||
    groupedLinks.value.live.length > 0 ||
    groupedLinks.value.guide.length > 0,
)
const showActionsBar = computed(() => firebaseReady || hasHeaderLinks.value)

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
    }"
  >
    <div class="sc-head">
      <div class="sc-head-top">
        <div class="sc-head-main">
          <div class="sc-meta">
            <span class="badge b-round">{{ build.legacyId ? `#${build.legacyId}` : '•' }}</span>
            <span v-if="sortMode !== 'default'" class="sort-badge">{{ scoreText }}</span>
            <span class="badge" :class="`b-${build.category}`">{{ m.categories[build.category] }}</span>
            <span
              v-for="sc in build.secondaryCategories"
              :key="sc"
              class="badge badge-sec"
              :class="`b-${sc}`"
            >
              {{ m.categories[sc] }}
            </span>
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
            <span v-if="buildRev > 1" class="badge b-round">{{ m.improveRevLabel }} {{ buildRev }}</span>
            <span v-if="showLocalPobPath"><code>{{ build.provenance.pobCodePath }}</code></span>
          </div>
        </div>

        <div class="sc-head-side">
          <div class="sc-nav">
            <button class="btn" :disabled="index <= 0" @click="emit('prev')">←</button>
            <span style="font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums">{{ index + 1 }}/{{ total }}</span>
            <button class="btn" :disabled="index >= total - 1" @click="emit('next')">→</button>
            <button
              class="btn share-btn"
              :class="{ 'is-copied': shareState === 'copied', 'is-error': shareState === 'error' }"
              :title="m.shareBtnTitle"
              :aria-label="m.shareBtnTitle"
              @click="shareBuild"
            >
              <UiIcon :name="shareState === 'copied' ? 'action:check' : 'action:share'" />
              <span>{{ shareState === 'copied' ? m.shareCopied : shareState === 'error' ? m.shareFailed : m.shareBtn }}</span>
            </button>
            <button class="star-btn" :class="{ on: isFav }" style="font-size:20px" @click="emit('toggleFav')">
              {{ isFav ? '★' : '☆' }}
            </button>
          </div>

          <div v-if="build.kind === 'build'" class="sc-rating-box">
            <div class="sc-rating-head">
              <span class="sc-rating-title">{{ m.ratingsHeaderTitle }}</span>
              <span v-if="avgScore !== null" class="sc-rating-avg">★ {{ avgScore.toFixed(1) }}</span>
            </div>
            <RatingBars :profile="build.profile" :m="m" compact />
            <div v-if="build.scaling" class="sc-scaling-row">
              <div class="sc-scaling-head">
                <HoverTooltip
                  :title="m.scalingHint.title"
                  :body="m.scalingHint.summary"
                  :lines="m.scalingHint.scale"
                >
                  <span class="rating-lbl-tip sc-scaling-lbl">
                    {{ build.scaling.status === 'limited' ? m.scalingNoteLabel : m.scalingLabel }}
                  </span>
                </HoverTooltip>
                <span class="sc-scaling-val-wrap">
                  <span v-if="build.scaling.basis && build.scaling.status === 'rated'" class="badge b-round sc-scaling-basis">
                    {{ m.scalingBasisLabels[build.scaling.basis] }}
                  </span>
                  <span v-if="build.scaling.status === 'not_calculable'" class="badge sc-scaling-na">
                    {{ m.scalingNotCalculable }}
                  </span>
                  <b v-else-if="build.scaling.status === 'rated' && typeof build.scaling.value === 'number'" class="sc-scaling-val">
                    {{ build.scaling.value }}/5
                  </b>
                </span>
              </div>
              <p v-if="build.scaling.note" class="sc-scaling-note">{{ build.scaling.note }}</p>
            </div>
          </div>
        </div>
      </div>

      <div v-if="showActionsBar" class="sc-actions-bar">
        <div v-if="firebaseReady" class="react-row">
          <button
            type="button"
            class="btn btn-sm react-btn react-like"
            :class="{ active: myVote === 'like' }"
            :disabled="voting"
            :title="activeUid ? m.voteLike : m.voteSignInHint"
            @click="castVote('like')"
          >
            <UiIcon name="action:thumb-up" />
            <span>{{ m.voteLike }}</span>
            <b>{{ buildStats.likes }}</b>
          </button>
          <button
            type="button"
            class="btn btn-sm react-btn react-dislike"
            :class="{ active: myVote === 'dislike' }"
            :disabled="voting"
            :title="activeUid ? m.voteDislike : m.voteSignInHint"
            @click="castVote('dislike')"
          >
            <UiIcon name="action:thumb-down" />
            <span>{{ m.voteDislike }}</span>
            <b>{{ buildStats.dislikes }}</b>
          </button>
          <button
            type="button"
            class="btn btn-sm react-btn react-broken"
            :class="{ active: myVote === 'broken' }"
            :disabled="voting"
            :title="activeUid ? m.voteBroken : m.voteSignInHint"
            @click="castVote('broken')"
          >
            <UiIcon name="cat:trap" />
            <span>{{ m.voteBroken }}</span>
            <b>{{ buildStats.broken }}</b>
          </button>
          <div v-if="showImproveBtn" ref="improveWrapEl" class="links-dropdown improve-wrap">
            <button
              type="button"
              class="btn btn-sm react-btn react-improve"
              :class="{ active: myImproveReason !== null }"
              :disabled="requestingImprove"
              :aria-expanded="openMenu === 'improve'"
              :title="activeUid ? m.improveMenuTitle : m.improveSignInHint"
              @click.stop="toggleMenu('improve')"
            >
              <UiIcon name="action:wrench" />
              <span>{{ m.improveBtn }}</span>
              <b>{{ buildImproveStats.total }}</b>
            </button>
            <div v-if="openMenu === 'improve'" class="links-menu improve-menu" role="menu">
              <div class="improve-menu-head">
                <span>{{ m.improveMenuTitle }}</span>
                <span class="badge b-round">{{ m.improveRevLabel }} {{ buildRev }}</span>
              </div>
              <button
                v-for="rs in IMPROVE_REASONS"
                :key="rs"
                type="button"
                class="links-menu-item improve-reason-item"
                :class="{ active: myImproveReason === rs }"
                role="menuitemradio"
                :aria-checked="myImproveReason === rs"
                :disabled="requestingImprove"
                @click="onSelectImproveReason(rs)"
              >
                <span>{{ m.improveReasons[rs] }}</span>
                <b>{{ buildImproveStats[rs] }}</b>
              </button>
              <button
                v-if="myImproveReason"
                type="button"
                class="links-menu-item improve-withdraw-item"
                :disabled="requestingImprove"
                @click="onSelectImproveReason(myImproveReason)"
              >
                <span>{{ m.improveWithdrawBtn }}</span>
              </button>
              <div v-if="improveError" class="react-err improve-menu-err">{{ improveError }}</div>
            </div>
          </div>
          <span v-if="buildStats.comments > 0" class="react-cmt-count">{{ buildStats.comments }} {{ m.commentsTitle.split(' ')[0].toLowerCase() }}</span>
          <span v-if="voteError" class="react-err">{{ voteError }}</span>
          <span v-if="improveError && openMenu !== 'improve'" class="react-err">{{ improveError }}</span>
        </div>

        <div v-if="hasHeaderLinks" ref="linksWrapEl" class="sc-links-right">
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
          <template v-if="groupedLinks.pob.length === 1">
            <a
              :href="groupedLinks.pob[0].safeUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-sm ref-pob-btn"
              :title="groupedLinks.pob[0].displayLabel"
            >
              <span>{{ m.proximatePobLabel }}</span>
              <UiIcon name="action:external" />
            </a>
          </template>
          <div v-else-if="groupedLinks.pob.length > 1" class="links-dropdown">
            <button
              type="button"
              class="btn btn-sm ref-pob-btn"
              :aria-expanded="openMenu === 'pob'"
              @click.stop="toggleMenu('pob')"
            >
              <span>{{ m.proximatePobLabel }} ({{ groupedLinks.pob.length }})</span>
              <UiIcon name="action:chevron-down" />
            </button>
            <div v-if="openMenu === 'pob'" class="links-menu" role="menu">
              <a
                v-for="ln in groupedLinks.pob"
                :key="ln.safeUrl"
                :href="ln.safeUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="links-menu-item"
                role="menuitem"
                @click="closeMenus"
              >
                <span>{{ ln.displayLabel }}</span>
                <UiIcon name="action:external" />
              </a>
            </div>
          </div>

          <div v-if="groupedLinks.live.length" class="links-dropdown">
            <button
              type="button"
              class="btn btn-sm ref-live-btn"
              :aria-expanded="openMenu === 'live'"
              @click.stop="toggleMenu('live')"
            >
              <span>{{ m.liveBuildsLabel }} ({{ groupedLinks.live.length }})</span>
              <UiIcon name="action:chevron-down" />
            </button>
            <div v-if="openMenu === 'live'" class="links-menu" role="menu">
              <a
                v-for="ln in groupedLinks.live"
                :key="ln.safeUrl"
                :href="ln.safeUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="links-menu-item"
                role="menuitem"
                @click="closeMenus"
              >
                <span>{{ ln.displayLabel }}</span>
                <UiIcon name="action:external" />
              </a>
            </div>
          </div>

          <div v-if="groupedLinks.guide.length" class="links-dropdown">
            <button
              type="button"
              class="btn btn-sm ref-guide-btn"
              :aria-expanded="openMenu === 'guide'"
              @click.stop="toggleMenu('guide')"
            >
              <span>{{ m.guideLinksLabel }} ({{ groupedLinks.guide.length }})</span>
              <UiIcon name="action:chevron-down" />
            </button>
            <div v-if="openMenu === 'guide'" class="links-menu" role="menu">
              <a
                v-for="ln in groupedLinks.guide"
                :key="ln.safeUrl"
                :href="ln.safeUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="links-menu-item"
                role="menuitem"
                @click="closeMenus"
              >
                <span>{{ ln.displayLabel }}</span>
                <UiIcon name="action:external" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showGuideRequestBtn" class="incomplete-banner">
      <div class="incomplete-banner-main">
        <span>{{ m.incompleteBanner }}</span>
        <span v-if="build.missingSections.length">
          <b>{{ m.missingSectionsLabel }}</b> {{ build.missingSections.join(', ') }}
        </span>
      </div>
      <div v-if="firebaseReady" class="incomplete-banner-actions">
        <button
          type="button"
          class="btn btn-sm react-btn guide-req-btn"
          :class="{ active: myGuideRequested }"
          :disabled="requestingGuide"
          :title="activeUid ? (myGuideRequested ? m.guideRequestCancelHint : m.guideRequestBtn) : m.guideRequestSignInHint"
          @click="onToggleGuideRequest"
        >
          <UiIcon :name="myGuideRequested ? 'action:check' : 'action:file-plus'" />
          <span>{{ myGuideRequested ? m.guideRequestedBtn : m.guideRequestBtn }}</span>
          <b>{{ buildStats.guideRequests }}</b>
        </button>
        <span v-if="guideRequestError" class="react-err">{{ guideRequestError }}</span>
      </div>
    </div>

    <DeepGuideTabs
      v-if="build.deepGuide && build.detailLevel === 'full'"
      :guide="build.deepGuide"
      :tab="guideTab"
      :entities="entities"
      :pob-links="groupedLinks.pob"
      :pob-code-path="showLocalPobPath ? build.provenance.pobCodePath : null"
      :build-file-download="buildFileDownload"
      :m="m"
      @set-tab="emit('setGuideTab', $event)"
    />

    <template v-if="!build.deepGuide || build.detailLevel !== 'full' || guideTab === 'overview'">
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

    <BuildComments
      :build-id="build.id"
      :m="m"
      @update-stats="(id, st) => emit('updateStats', id, st)"
      @auth-change="onCommentsAuthChange"
    />
  </article>
</template>
