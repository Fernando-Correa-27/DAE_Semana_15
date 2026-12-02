import { STORAGE_KEYS } from '../utils/constants'

/**
 * The only module that owns session tokens.
 *
 * The access token lives in a module variable: it is lost on purpose when the
 * page reloads, so an injected script cannot read it from localStorage. The
 * refresh token and the public identity share one storage entry because both
 * are needed to restore the session; the access token is never written there.
 */
let accessToken = ''
let storedSession = readStoredSession()
const listeners = new Set()

function sanitizeUser(user) {
  if (!user || typeof user.username !== 'string' || !user.username.trim()) return null

  return {
    id: user.id ?? null,
    username: user.username,
    first_name: typeof user.first_name === 'string' ? user.first_name : '',
    last_name: typeof user.last_name === 'string' ? user.last_name : '',
    is_staff: Boolean(user.is_staff),
  }
}

/**
 * Reads the persisted half of the session. Any malformed value is discarded so
 * a broken entry can never block the login screen or grant a session.
 */
function readStoredSession() {
  try {
    if (typeof window === 'undefined') return null

    const raw = window.localStorage.getItem(STORAGE_KEYS.AUTH)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.refresh !== 'string' || !parsed.refresh.trim()) return null

    const user = sanitizeUser(parsed.user)
    if (!user) return null

    return { refresh: parsed.refresh, user }
  } catch {
    return null
  }
}

function persist() {
  try {
    if (typeof window === 'undefined') return

    if (!storedSession) {
      window.localStorage.removeItem(STORAGE_KEYS.AUTH)
      return
    }

    window.localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(storedSession))
  } catch {
    // An unavailable storage must not break a valid in-memory session.
  }
}

function notify(reason) {
  listeners.forEach((listener) => {
    try {
      listener(reason)
    } catch {
      // One broken listener cannot stop the others.
    }
  })
}

export function getAccessToken() {
  return accessToken
}

export function getRefreshToken() {
  return storedSession?.refresh ?? ''
}

export function getStoredUser() {
  return storedSession?.user ?? null
}

/** Starts a session after a successful login. */
export function saveSession({ access, refresh, user }) {
  accessToken = typeof access === 'string' ? access : ''

  const safeUser = sanitizeUser(user)
  const safeRefresh = typeof refresh === 'string' ? refresh.trim() : ''

  storedSession = safeUser && safeRefresh ? { refresh: safeRefresh, user: safeUser } : null
  persist()
}

/** Replaces only the short-lived access token, kept in memory. */
export function setAccessToken(token) {
  accessToken = typeof token === 'string' ? token : ''
}

/** Stores the rotated refresh token after a successful refresh. */
export function setRefreshToken(refresh) {
  if (!storedSession || typeof refresh !== 'string' || !refresh.trim()) return

  storedSession = { ...storedSession, refresh }
  persist()
}

/** Removes the session silently. Used by logout and by failed bootstraps. */
export function clearSession() {
  accessToken = ''
  storedSession = null
  persist()
}

/**
 * Removes the session and tells every subscriber that it expired, so the UI
 * can send the user to the login screen with a safe `next` path.
 */
export function expireSession() {
  clearSession()
  notify('expired')
}

export function subscribeToSession(listener) {
  if (typeof listener !== 'function') return () => {}

  listeners.add(listener)
  return () => listeners.delete(listener)
}
