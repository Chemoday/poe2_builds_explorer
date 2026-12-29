import { FIREBASE_CONFIG, isFirebaseConfigured } from '../config/firebase'

type AnalyticsHandle = {
  analyticsMod: typeof import('firebase/analytics')
  analytics: import('firebase/analytics').Analytics
}

let handlePromise: Promise<AnalyticsHandle | null> | null = null

function shouldEnableAnalytics(): boolean {
  if (typeof window === 'undefined') return false
  if (!isFirebaseConfigured() || !FIREBASE_CONFIG.measurementId) return false
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false
  return true
}

export function initAnalytics(): Promise<AnalyticsHandle | null> {
  if (!shouldEnableAnalytics()) return Promise.resolve(null)
  if (!handlePromise) {
    handlePromise = (async () => {
      try {
        const [appMod, analyticsMod] = await Promise.all([
          import('firebase/app'),
          import('firebase/analytics'),
        ])
        if (!(await analyticsMod.isSupported())) return null
        const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG)
        const analytics = analyticsMod.getAnalytics(app)
        return { analyticsMod, analytics }
      } catch {
        // Silently ignore ad-blockers / restricted environments
        return null
      }
    })()
  }
  return handlePromise
}

export async function logAtlasEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>,
): Promise<void> {
  const handle = await initAnalytics()
  if (!handle) return
  try {
    handle.analyticsMod.logEvent(handle.analytics, eventName, params)
  } catch {
    // Ignore analytics delivery failures
  }
}
