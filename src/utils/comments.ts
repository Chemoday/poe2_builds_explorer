export type CommentTag = 'note' | 'works' | 'outdated' | 'broken'

export const COMMENT_TAGS: CommentTag[] = ['note', 'works', 'outdated', 'broken']
export const COMMENT_MAX_LENGTH = 1000
export const COMMENT_AUTHOR_MAX_LENGTH = 32
export const BUILD_ID_SAFE_RE = /^[a-zA-Z0-9._-]{1,120}$/

export interface BuildComment {
  id: string
  uid: string
  authorName: string
  tag: CommentTag
  text: string
  createdAtMs: number
}

export interface CommentSummary {
  works: number
  outdated: number
  broken: number
  total: number
}

export function isValidCommentTag(value: unknown): value is CommentTag {
  return typeof value === 'string' && (COMMENT_TAGS as string[]).includes(value)
}

export function isSafeBuildDocId(buildId: string): boolean {
  return BUILD_ID_SAFE_RE.test(buildId)
}

export function normalizeAuthorName(displayName: string | null | undefined): string {
  const cleaned = String(displayName || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'Anonymous'
  return cleaned.slice(0, COMMENT_AUTHOR_MAX_LENGTH)
}

export function anonymousAliasFromUid(uid: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < uid.length; i++) {
    hash ^= uid.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0').slice(-4)
  return `Exile-${hex}`
}

export function resolveAuthorLabel(nickname: string | null | undefined, uid: string): string {
  const cleaned = String(nickname || '').replace(/\s+/g, ' ').trim()
  if (cleaned) return cleaned.slice(0, COMMENT_AUTHOR_MAX_LENGTH)
  return uid ? anonymousAliasFromUid(uid) : 'Anonymous'
}

export function validateCommentDraft(
  tag: CommentTag,
  rawText: string,
): { ok: true; text: string } | { ok: false; reason: 'empty' | 'too_long' } {
  const text = rawText.trim()
  if (text.length > COMMENT_MAX_LENGTH) return { ok: false, reason: 'too_long' }
  if (!text && tag === 'note') return { ok: false, reason: 'empty' }
  return { ok: true, text }
}

export function summarizeComments(comments: BuildComment[]): CommentSummary {
  const summary: CommentSummary = { works: 0, outdated: 0, broken: 0, total: comments.length }
  for (const c of comments) {
    if (c.tag === 'works') summary.works += 1
    else if (c.tag === 'outdated') summary.outdated += 1
    else if (c.tag === 'broken') summary.broken += 1
  }
  return summary
}

export function canDeleteComment(
  commentUid: string,
  currentUid: string | null | undefined,
  adminUid: string,
): boolean {
  if (!currentUid) return false
  return currentUid === commentUid || (Boolean(adminUid) && currentUid === adminUid)
}

export function formatCommentDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'just now'
  try {
    return new Intl.DateTimeFormat('en', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms))
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
  }
}
