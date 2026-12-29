export interface FirebaseWebConfig {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket?: string
  messagingSenderId?: string
  appId: string
  measurementId?: string
}

const env = import.meta.env

export const FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: String(env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: String(env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET || '').trim() || undefined,
  messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim() || undefined,
  appId: String(env.VITE_FIREBASE_APP_ID || '').trim(),
  measurementId: String(env.VITE_FIREBASE_MEASUREMENT_ID || '').trim() || undefined,
}

export const FIREBASE_ADMIN_UID = String(env.VITE_FIREBASE_ADMIN_UID || '').trim()

export function isFirebaseConfigured(cfg: FirebaseWebConfig = FIREBASE_CONFIG): boolean {
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId)
}
