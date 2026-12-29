<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Messages } from '../i18n/messages'
import type { BuildCommunityStats } from '../types/atlas'
import { FIREBASE_ADMIN_UID, isFirebaseConfigured } from '../config/firebase'
import type { BuildComment, CommentTag } from '../utils/comments'
import {
  COMMENT_AUTHOR_MAX_LENGTH,
  COMMENT_MAX_LENGTH,
  COMMENT_TAGS,
  anonymousAliasFromUid,
  canDeleteComment,
  formatCommentDate,
  summarizeComments,
  validateCommentDraft,
} from '../utils/comments'
import type { CommentUser } from '../services/firebaseComments'
import {
  deleteBuildComment,
  fetchBuildComments,
  postBuildComment,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthUser,
} from '../services/firebaseComments'

const props = defineProps<{
  buildId: string
  isTrap: boolean
  m: Messages
}>()

const emit = defineEmits<{
  (e: 'updateStats', buildId: string, stats: BuildCommunityStats): void
  (e: 'authChange', uid: string | null): void
}>()

const configured = isFirebaseConfigured()
const expanded = ref(false)
const loading = ref(false)
const posting = ref(false)
const signingIn = ref(false)
const deletingId = ref<string | null>(null)
const errorMsg = ref('')
const LS_NICK = 'poe2_build_atlas_comment_nick_v1'

function readNick(): string {
  try {
    return localStorage.getItem(LS_NICK) || ''
  } catch {
    return ''
  }
}

function writeNick(val: string) {
  try {
    const trimmed = val.trim().slice(0, COMMENT_AUTHOR_MAX_LENGTH)
    if (trimmed) localStorage.setItem(LS_NICK, trimmed)
    else localStorage.removeItem(LS_NICK)
  } catch {
    // Ignore storage errors
  }
}

const draftTag = ref<CommentTag>('note')
const draftText = ref('')
const nickname = ref(readNick())
const comments = ref<BuildComment[]>([])
const user = ref<CommentUser | null>(null)

const anonAlias = computed(() => (user.value ? anonymousAliasFromUid(user.value.uid) : 'Anonymous'))

let unsubAuth: (() => void) | null = null
let activeLoadToken = 0

const summary = computed(() => summarizeComments(comments.value))

const remainingChars = computed(() => COMMENT_MAX_LENGTH - draftText.value.length)

async function ensureAuthListener() {
  if (!configured || unsubAuth) return
  try {
    unsubAuth = await subscribeAuthUser((u) => {
      user.value = u
      emit('authChange', u?.uid ?? null)
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  }
}

async function loadComments() {
  if (!configured) return
  const token = ++activeLoadToken
  loading.value = true
  errorMsg.value = ''
  try {
    const list = await fetchBuildComments(props.buildId)
    if (token === activeLoadToken) comments.value = list
  } catch (err) {
    if (token === activeLoadToken) {
      errorMsg.value = err instanceof Error ? err.message : String(err)
    }
  } finally {
    if (token === activeLoadToken) loading.value = false
  }
}

async function toggleExpanded() {
  expanded.value = !expanded.value
  if (expanded.value && configured) {
    await ensureAuthListener()
    await loadComments()
  }
}

async function handleSignIn() {
  if (!configured) return
  signingIn.value = true
  errorMsg.value = ''
  try {
    await ensureAuthListener()
    user.value = await signInWithGoogle()
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    signingIn.value = false
  }
}

async function handleSignOut() {
  errorMsg.value = ''
  try {
    await signOutGoogle()
    user.value = null
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  }
}

async function handleSubmit() {
  if (!user.value) return
  const check = validateCommentDraft(draftTag.value, draftText.value)
  if (!check.ok) {
    errorMsg.value = check.reason === 'too_long' ? props.m.commentTooLong : props.m.commentEmpty
    return
  }
  posting.value = true
  errorMsg.value = ''
  try {
    writeNick(nickname.value)
    const { comment, stats } = await postBuildComment(props.buildId, user.value, nickname.value, draftTag.value, check.text)
    comments.value = [comment, ...comments.value]
    emit('updateStats', props.buildId, stats)
    draftText.value = ''
    draftTag.value = 'note'
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    posting.value = false
  }
}

async function handleDelete(commentId: string) {
  deletingId.value = commentId
  errorMsg.value = ''
  try {
    const updated = await deleteBuildComment(props.buildId, commentId)
    comments.value = comments.value.filter((c) => c.id !== commentId)
    if (updated) emit('updateStats', props.buildId, updated)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    deletingId.value = null
  }
}

function canRemove(uid: string): boolean {
  return canDeleteComment(uid, user.value?.uid, FIREBASE_ADMIN_UID)
}

watch(
  () => props.buildId,
  () => {
    comments.value = []
    errorMsg.value = ''
    draftText.value = ''
    draftTag.value = 'note'
    if (expanded.value && configured) {
      loadComments()
    }
  },
)

onBeforeUnmount(() => {
  unsubAuth?.()
  unsubAuth = null
})
</script>

<template>
  <section class="card-box comments-box">
    <div class="comments-head">
      <div class="comments-title-wrap">
        <h3>{{ isTrap ? m.commentsTitleTrap : m.commentsTitle }}</h3>
        <span v-if="expanded && summary.total > 0" class="badge b-round">{{ summary.total }}</span>
        <span v-if="expanded && summary.works > 0" class="badge cmt-tag-works">{{ m.commentTags.works }}: {{ summary.works }}</span>
        <span v-if="expanded && summary.outdated > 0" class="badge cmt-tag-outdated">{{ m.commentTags.outdated }}: {{ summary.outdated }}</span>
        <span v-if="expanded && summary.broken > 0" class="badge cmt-tag-broken">{{ m.commentTags.broken }}: {{ summary.broken }}</span>
      </div>
      <button class="btn" @click="toggleExpanded">
        {{ expanded ? m.commentsHide : m.commentsShow }}
      </button>
    </div>

    <div v-if="expanded" class="comments-body">
      <p v-if="!configured" class="comments-hint">
        {{ m.commentsUnconfigured }}
      </p>

      <template v-else>
        <div class="comments-auth">
          <template v-if="user">
            <span class="comments-user">{{ m.commentsSignedInAnon }} <b>{{ nickname.trim() || anonAlias }}</b></span>
            <button class="btn" @click="handleSignOut">{{ m.commentsSignOut }}</button>
          </template>
          <template v-else>
            <span class="comments-hint">{{ m.commentsSignInHint }}</span>
            <button class="btn primary" :disabled="signingIn" @click="handleSignIn">
              {{ signingIn ? m.commentsSigningIn : m.commentsSignInGoogle }}
            </button>
          </template>
        </div>

        <form v-if="user" class="comments-form" @submit.prevent="handleSubmit">
          <div class="comments-nick-row">
            <label class="comments-hint" :for="`cmt-nick-${buildId}`">{{ m.commentsNicknameLabel }}</label>
            <input
              :id="`cmt-nick-${buildId}`"
              v-model="nickname"
              type="text"
              class="comments-nick-input"
              :maxlength="COMMENT_AUTHOR_MAX_LENGTH"
              :placeholder="`${m.commentsNicknamePlaceholder} (${anonAlias})`"
              @change="writeNick(nickname)"
            />
          </div>
          <div class="comments-tags" role="group" :aria-label="m.commentTagLabel">
            <button
              v-for="tag in COMMENT_TAGS"
              :key="tag"
              type="button"
              class="btn btn-sm cmt-pill"
              :class="[`cmt-pill-${tag}`, { active: draftTag === tag }]"
              @click="draftTag = tag"
            >
              {{ m.commentTags[tag] }}
            </button>
          </div>
          <textarea
            v-model="draftText"
            class="comments-textarea"
            :maxlength="COMMENT_MAX_LENGTH"
            rows="3"
            :placeholder="m.commentPlaceholder"
          />
          <div class="comments-form-foot">
            <span class="comments-hint">{{ remainingChars }} / {{ COMMENT_MAX_LENGTH }}</span>
            <button class="btn primary" type="submit" :disabled="posting">
              {{ posting ? m.commentsPosting : m.commentsPost }}
            </button>
          </div>
        </form>

        <div v-if="errorMsg" class="comments-error">{{ errorMsg }}</div>

        <div v-if="loading" class="comments-hint">{{ m.commentsLoading }}</div>
        <div v-else-if="!comments.length" class="comments-hint">{{ m.commentsEmpty }}</div>
        <ul v-else class="comments-list">
          <li v-for="c in comments" :key="c.id" class="comment-item">
            <div class="comment-meta">
              <div class="comment-meta-left">
                <b>{{ c.authorName }}</b>
                <span class="badge" :class="`cmt-tag-${c.tag}`">{{ m.commentTags[c.tag] }}</span>
                <span class="comment-date">{{ formatCommentDate(c.createdAtMs) }}</span>
              </div>
              <button
                v-if="canRemove(c.uid)"
                class="btn comment-del"
                :disabled="deletingId === c.id"
                @click="handleDelete(c.id)"
              >
                {{ m.commentsDelete }}
              </button>
            </div>
            <p v-if="c.text" class="comment-text">{{ c.text }}</p>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>
