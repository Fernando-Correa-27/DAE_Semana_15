import { STORAGE_KEYS } from './constants'

/**
 * Reads the session without contacting the API. Any malformed value is
 * discarded so a broken localStorage entry can never block the login screen.
 */
export function readAuthSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AUTH)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    if (typeof parsed.token !== 'string' || !parsed.token.trim()) return null
    if (!parsed.user || typeof parsed.user.username !== 'string') return null

    return {
      token: parsed.token,
      user: {
        id: parsed.user.id ?? null,
        username: parsed.user.username,
        first_name: parsed.user.first_name ?? '',
        last_name: parsed.user.last_name ?? '',
      },
    }
  } catch {
    return null
  }
}

export function saveAuthSession(session) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(session))
  } catch {
    // A storage failure must not break a valid in-memory login.
  }
}

export function clearAuthSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.AUTH)
  } catch {
    // Ignore unavailable storage.
  }
}

export function getStoredToken() {
  return readAuthSession()?.token ?? ''
}
