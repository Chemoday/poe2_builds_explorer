import { FIREBASE_CONFIG, isFirebaseConfigured } from '../config/firebase'
import type { BuildCommunityStats, BuildImproveStats, ImproveReason, VoteKind } from '../types/atlas'
import type { BuildComment, CommentTag } from '../utils/comments'
import { isSafeBuildDocId, isValidCommentTag, normalizeAuthorName, resolveAuthorLabel } from '../utils/comments'
import {
  applyCommentDelta,
  applyGuideRequestDelta,
  applyImproveDelta,
  applyVoteDelta,
  emptyCommunityStats,
  emptyImproveStats,
  improveDocId,
  improveUserDocId,
  isValidImproveReason,
  isValidVoteKind,
  normalizeBuildRevision,
  normalizeCommunityStats,
  normalizeImproveStats,
} from '../utils/communityStats'

export interface CommentUser {
  uid: string
}

interface LazyClients {
  authMod: typeof import('firebase/auth')
  fsMod: typeof import('firebase/firestore/lite')
  auth: import('firebase/auth').Auth
  db: import('firebase/firestore/lite').Firestore
}

let clientPromise: Promise<LazyClients> | null = null

async function getClients(): Promise<LazyClients> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase comments are not configured.')
  }
  if (!clientPromise) {
    clientPromise = (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore/lite'),
      ])
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG)
      const auth = authMod.getAuth(app)
      const db = fsMod.getFirestore(app)
      return { authMod, fsMod, auth, db }
    })()
  }
  return clientPromise
}

function toCommentUser(user: import('firebase/auth').User | null): CommentUser | null {
  if (!user) return null
  // Intentionally never read displayName, email, or photoURL from the Google account.
  return { uid: user.uid }
}

export async function subscribeAuthUser(onChange: (user: CommentUser | null) => void): Promise<() => void> {
  const { authMod, auth } = await getClients()
  return authMod.onAuthStateChanged(auth, (user) => onChange(toCommentUser(user)))
}

export async function getCurrentAuthUser(): Promise<CommentUser | null> {
  const { auth } = await getClients()
  return toCommentUser(auth.currentUser)
}

export async function signInWithGoogle(): Promise<CommentUser> {
  const { authMod, auth } = await getClients()
  const provider = new authMod.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const cred = await authMod.signInWithPopup(auth, provider)
  const user = toCommentUser(cred.user)
  if (!user) throw new Error('Google sign-in returned no user.')
  return user
}

export async function signOutGoogle(): Promise<void> {
  const { authMod, auth } = await getClients()
  await authMod.signOut(auth)
}

export async function fetchAllCommunityStats(): Promise<Record<string, BuildCommunityStats>> {
  const { fsMod, db } = await getClients()
  const snap = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'stats'), fsMod.limit(1000)))
  const out: Record<string, BuildCommunityStats> = {}
  for (const docSnap of snap.docs) {
    out[docSnap.id] = normalizeCommunityStats(docSnap.data())
  }
  return out
}

export async function fetchAllImproveStats(): Promise<Record<string, BuildImproveStats>> {
  const { fsMod, db } = await getClients()
  const q = fsMod.query(
    fsMod.collection(db, 'improveStats'),
    fsMod.orderBy('total', 'desc'),
    fsMod.limit(1000),
  )
  const snap = await fsMod.getDocs(q)
  const out: Record<string, BuildImproveStats> = {}
  for (const docSnap of snap.docs) {
    out[docSnap.id] = normalizeImproveStats(docSnap.data(), docSnap.id.split('__r')[0] || '')
  }
  return out
}

export async function fetchUserImproveRequest(
  buildId: string,
  rev: number,
  uid: string,
): Promise<ImproveReason | null> {
  if (!isSafeBuildDocId(buildId) || !uid) return null
  const safeRev = normalizeBuildRevision(rev)
  const { fsMod, db } = await getClients()
  const snap = await fsMod.getDoc(
    fsMod.doc(db, 'builds', buildId, 'improveRequests', improveUserDocId(uid, safeRev)),
  )
  if (!snap.exists()) return null
  const raw = snap.data().reason
  return isValidImproveReason(raw) ? raw : null
}

export async function toggleImproveRequest(
  buildId: string,
  rev: number,
  uid: string,
  clicked: ImproveReason,
): Promise<{ reason: ImproveReason | null; stats: BuildImproveStats }> {
  if (!isSafeBuildDocId(buildId)) throw new Error('Invalid build ID.')
  const safeRev = normalizeBuildRevision(rev)
  const docId = improveDocId(buildId, safeRev)
  const { fsMod, db } = await getClients()
  const reqRef = fsMod.doc(db, 'builds', buildId, 'improveRequests', improveUserDocId(uid, safeRev))
  const statsRef = fsMod.doc(db, 'improveStats', docId)

  return fsMod.runTransaction(db, async (tx) => {
    const [reqSnap, statsSnap] = await Promise.all([tx.get(reqRef), tx.get(statsRef)])
    const rawOld = reqSnap.exists() ? reqSnap.data().reason : null
    const oldReason: ImproveReason | null = isValidImproveReason(rawOld) ? rawOld : null
    const newReason: ImproveReason | null = oldReason === clicked ? null : clicked
    const prevStats = statsSnap.exists()
      ? normalizeImproveStats(statsSnap.data(), buildId, safeRev)
      : emptyImproveStats(buildId, safeRev)
    const nextStats = applyImproveDelta(prevStats, oldReason, newReason)

    if (newReason === null) {
      tx.delete(reqRef)
    } else {
      tx.set(reqRef, {
        uid,
        rev: safeRev,
        reason: newReason,
        updatedAt: fsMod.serverTimestamp(),
      })
    }
    tx.set(statsRef, nextStats)
    return { reason: newReason, stats: nextStats }
  })
}

export async function fetchUserVote(buildId: string, uid: string): Promise<VoteKind | null> {
  if (!isSafeBuildDocId(buildId) || !uid) return null
  const { fsMod, db } = await getClients()
  const snap = await fsMod.getDoc(fsMod.doc(db, 'builds', buildId, 'votes', uid))
  if (!snap.exists()) return null
  const raw = snap.data().vote
  return isValidVoteKind(raw) ? raw : null
}

export async function toggleBuildVote(
  buildId: string,
  uid: string,
  clicked: VoteKind,
): Promise<{ vote: VoteKind | null; stats: BuildCommunityStats }> {
  if (!isSafeBuildDocId(buildId)) throw new Error('Invalid build ID.')
  const { fsMod, db } = await getClients()
  const voteRef = fsMod.doc(db, 'builds', buildId, 'votes', uid)
  const statsRef = fsMod.doc(db, 'stats', buildId)

  return fsMod.runTransaction(db, async (tx) => {
    const [voteSnap, statsSnap] = await Promise.all([tx.get(voteRef), tx.get(statsRef)])
    const rawOld = voteSnap.exists() ? voteSnap.data().vote : null
    const oldVote: VoteKind | null = isValidVoteKind(rawOld) ? rawOld : null
    const newVote: VoteKind | null = oldVote === clicked ? null : clicked
    const prevStats = statsSnap.exists() ? normalizeCommunityStats(statsSnap.data()) : emptyCommunityStats()
    const nextStats = applyVoteDelta(prevStats, oldVote, newVote)

    if (newVote === null) {
      tx.delete(voteRef)
    } else {
      tx.set(voteRef, { vote: newVote, updatedAt: fsMod.serverTimestamp() })
    }
    tx.set(statsRef, nextStats)
    return { vote: newVote, stats: nextStats }
  })
}

export async function fetchUserGuideRequest(buildId: string, uid: string): Promise<boolean> {
  if (!isSafeBuildDocId(buildId) || !uid) return false
  const { fsMod, db } = await getClients()
  const snap = await fsMod.getDoc(fsMod.doc(db, 'builds', buildId, 'guideRequests', uid))
  return snap.exists()
}

export async function toggleGuideRequest(
  buildId: string,
  uid: string,
): Promise<{ requested: boolean; stats: BuildCommunityStats }> {
  if (!isSafeBuildDocId(buildId)) throw new Error('Invalid build ID.')
  const { fsMod, db } = await getClients()
  const reqRef = fsMod.doc(db, 'builds', buildId, 'guideRequests', uid)
  const statsRef = fsMod.doc(db, 'stats', buildId)

  return fsMod.runTransaction(db, async (tx) => {
    const [reqSnap, statsSnap] = await Promise.all([tx.get(reqRef), tx.get(statsRef)])
    const wasRequested = reqSnap.exists()
    const requested = !wasRequested
    const prevStats = statsSnap.exists() ? normalizeCommunityStats(statsSnap.data()) : emptyCommunityStats()
    const nextStats = applyGuideRequestDelta(prevStats, requested ? 1 : -1)

    if (requested) {
      tx.set(reqRef, { requested: true, updatedAt: fsMod.serverTimestamp() })
    } else {
      tx.delete(reqRef)
    }
    tx.set(statsRef, nextStats)
    return { requested, stats: nextStats }
  })
}

export async function fetchBuildComments(buildId: string): Promise<BuildComment[]> {
  if (!isSafeBuildDocId(buildId)) return []
  const { fsMod, db } = await getClients()
  const ref = fsMod.collection(db, 'builds', buildId, 'comments')
  const q = fsMod.query(ref, fsMod.orderBy('createdAt', 'desc'), fsMod.limit(50))
  const snap = await fsMod.getDocs(q)
  const out: BuildComment[] = []
  for (const docSnap of snap.docs) {
    const data = docSnap.data()
    const createdAt = data.createdAt
    const createdAtMs =
      createdAt && typeof createdAt.toMillis === 'function' ? createdAt.toMillis() : Number(createdAt) || 0
    out.push({
      id: docSnap.id,
      uid: String(data.uid || ''),
      authorName: normalizeAuthorName(typeof data.authorName === 'string' ? data.authorName : 'Anonymous'),
      tag: isValidCommentTag(data.tag) ? data.tag : 'note',
      text: String(data.text || ''),
      createdAtMs,
    })
  }
  return out
}

export async function postBuildComment(
  buildId: string,
  user: CommentUser,
  nickname: string,
  tag: CommentTag,
  text: string,
): Promise<{ comment: BuildComment; stats: BuildCommunityStats }> {
  if (!isSafeBuildDocId(buildId)) throw new Error('Invalid build ID for comments.')
  const { fsMod, db } = await getClients()
  const commentsCol = fsMod.collection(db, 'builds', buildId, 'comments')
  const newCommentRef = fsMod.doc(commentsCol)
  const statsRef = fsMod.doc(db, 'stats', buildId)
  const payload = {
    uid: user.uid,
    authorName: resolveAuthorLabel(nickname, user.uid),
    tag,
    text,
    createdAt: fsMod.serverTimestamp(),
  }

  const nextStats = await fsMod.runTransaction(db, async (tx) => {
    const statsSnap = await tx.get(statsRef)
    const prevStats = statsSnap.exists() ? normalizeCommunityStats(statsSnap.data()) : emptyCommunityStats()
    const updated = applyCommentDelta(prevStats, 1)
    tx.set(newCommentRef, payload)
    tx.set(statsRef, updated)
    return updated
  })

  return {
    comment: {
      id: newCommentRef.id,
      uid: payload.uid,
      authorName: payload.authorName,
      tag,
      text,
      createdAtMs: Date.now(),
    },
    stats: nextStats,
  }
}

export async function deleteBuildComment(
  buildId: string,
  commentId: string,
): Promise<BuildCommunityStats | null> {
  if (!isSafeBuildDocId(buildId) || !commentId) return null
  const { fsMod, db } = await getClients()
  const commentRef = fsMod.doc(db, 'builds', buildId, 'comments', commentId)
  const statsRef = fsMod.doc(db, 'stats', buildId)

  return fsMod.runTransaction(db, async (tx) => {
    const statsSnap = await tx.get(statsRef)
    tx.delete(commentRef)
    if (!statsSnap.exists()) return null
    const updated = applyCommentDelta(normalizeCommunityStats(statsSnap.data()), -1)
    tx.set(statsRef, updated)
    return updated
  })
}
