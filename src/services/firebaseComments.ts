import { FIREBASE_CONFIG, isFirebaseConfigured } from '../config/firebase'
import type { BuildComment, CommentTag } from '../utils/comments'
import { isSafeBuildDocId, isValidCommentTag, normalizeAuthorName, resolveAuthorLabel } from '../utils/comments'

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
): Promise<BuildComment> {
  if (!isSafeBuildDocId(buildId)) throw new Error('Invalid build ID for comments.')
  const { fsMod, db } = await getClients()
  const ref = fsMod.collection(db, 'builds', buildId, 'comments')
  const payload = {
    uid: user.uid,
    authorName: resolveAuthorLabel(nickname, user.uid),
    tag,
    text,
    createdAt: fsMod.serverTimestamp(),
  }
  const created = await fsMod.addDoc(ref, payload)
  return {
    id: created.id,
    uid: payload.uid,
    authorName: payload.authorName,
    tag,
    text,
    createdAtMs: Date.now(),
  }
}

export async function deleteBuildComment(buildId: string, commentId: string): Promise<void> {
  if (!isSafeBuildDocId(buildId) || !commentId) return
  const { fsMod, db } = await getClients()
  await fsMod.deleteDoc(fsMod.doc(db, 'builds', buildId, 'comments', commentId))
}
