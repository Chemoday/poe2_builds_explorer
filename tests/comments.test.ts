import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  COMMENT_AUTHOR_MAX_LENGTH,
  COMMENT_MAX_LENGTH,
  anonymousAliasFromUid,
  canDeleteComment,
  isSafeBuildDocId,
  normalizeAuthorName,
  resolveAuthorLabel,
  summarizeComments,
  validateCommentDraft,
} from '../src/utils/comments'
import { isFirebaseConfigured } from '../src/config/firebase'
import type { BuildPack } from '../src/types/atlas'

const DATA = path.resolve(__dirname, '../public/data')

describe('firebase comments helpers', () => {
  it('validates drafts and allows tag-only status reports', () => {
    expect(validateCommentDraft('note', '   ')).toEqual({ ok: false, reason: 'empty' })
    expect(validateCommentDraft('works', '   ')).toEqual({ ok: true, text: '' })
    expect(validateCommentDraft('outdated', '  Changed in 1.0.1  ')).toEqual({
      ok: true,
      text: 'Changed in 1.0.1',
    })
    expect(validateCommentDraft('note', 'x'.repeat(COMMENT_MAX_LENGTH + 1))).toEqual({
      ok: false,
      reason: 'too_long',
    })
  })

  it('normalizes author names, derives anonymous aliases, and enforces delete permissions', () => {
    expect(normalizeAuthorName('   ')).toBe('Anonymous')
    expect(normalizeAuthorName('Alice   Smith')).toBe('Alice Smith')
    expect(normalizeAuthorName('a'.repeat(120))).toHaveLength(COMMENT_AUTHOR_MAX_LENGTH)

    const alias1 = anonymousAliasFromUid('uid-abc-123')
    const alias2 = anonymousAliasFromUid('uid-abc-123')
    const aliasOther = anonymousAliasFromUid('uid-xyz-999')
    expect(alias1).toMatch(/^Exile-[0-9a-f]{4}$/)
    expect(alias1).toBe(alias2)
    expect(alias1).not.toBe(aliasOther)

    expect(resolveAuthorLabel('   ', 'uid-abc-123')).toBe(alias1)
    expect(resolveAuthorLabel('  My  Nick  ', 'uid-abc-123')).toBe('My Nick')
    expect(resolveAuthorLabel('x'.repeat(60), 'uid-abc-123')).toHaveLength(COMMENT_AUTHOR_MAX_LENGTH)

    expect(canDeleteComment('u1', null, 'admin')).toBe(false)
    expect(canDeleteComment('u1', 'u1', '')).toBe(true)
    expect(canDeleteComment('u1', 'u2', 'admin')).toBe(false)
    expect(canDeleteComment('u1', 'admin', 'admin')).toBe(true)
  })

  it('summarizes tags and detects missing config cleanly', () => {
    expect(
      summarizeComments([
        { id: '1', uid: 'a', authorName: 'A', tag: 'works', text: '', createdAtMs: 1 },
        { id: '2', uid: 'b', authorName: 'B', tag: 'works', text: 'ok', createdAtMs: 2 },
        { id: '3', uid: 'c', authorName: 'C', tag: 'outdated', text: 'patch', createdAtMs: 3 },
        { id: '4', uid: 'd', authorName: 'D', tag: 'broken', text: 'no', createdAtMs: 4 },
        { id: '5', uid: 'e', authorName: 'E', tag: 'note', text: 'hi', createdAtMs: 5 },
      ]),
    ).toEqual({ works: 2, outdated: 1, broken: 1, total: 5 })

    expect(
      isFirebaseConfigured({ apiKey: '', authDomain: '', projectId: '', appId: '' }),
    ).toBe(false)
    expect(
      isFirebaseConfigured({ apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' }),
    ).toBe(true)
  })

  it('accepts every real build and trap ID as a safe Firestore document ID', () => {
    const packs = JSON.parse(fs.readFileSync(path.join(DATA, 'packs.json'), 'utf-8')) as BuildPack[]
    for (const id of packs.flatMap((p) => p.builds.map((b) => b.id))) {
      expect(isSafeBuildDocId(id), `unsafe id: ${id}`).toBe(true)
    }
    expect(isSafeBuildDocId('a/b')).toBe(false)
    expect(isSafeBuildDocId('')).toBe(false)
  })
})
