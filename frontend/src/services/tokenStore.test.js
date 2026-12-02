import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_KEY = 'dae.auth'

async function loadStore() {
  vi.resetModules()
  return import('./tokenStore')
}

describe('tokenStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('persists only the refresh token and the public identity', async () => {
    const store = await loadStore()

    store.saveSession({
      access: 'access-in-memory',
      refresh: 'refresh-in-storage',
      user: { id: 7, username: 'clienteA', first_name: 'Ana', is_staff: false },
    })

    expect(store.getAccessToken()).toBe('access-in-memory')
    expect(store.getRefreshToken()).toBe('refresh-in-storage')
    expect(store.getStoredUser()).toEqual({
      id: 7,
      username: 'clienteA',
      first_name: 'Ana',
      last_name: '',
      is_staff: false,
    })

    const raw = window.localStorage.getItem(AUTH_KEY)
    expect(raw).not.toBeNull()
    expect(raw).not.toContain('access-in-memory')
    expect(JSON.parse(raw)).toEqual({
      refresh: 'refresh-in-storage',
      user: {
        id: 7,
        username: 'clienteA',
        first_name: 'Ana',
        last_name: '',
        is_staff: false,
      },
    })
  })

  it('restores the identity from storage but never an access token', async () => {
    window.localStorage.setItem(
      AUTH_KEY,
      JSON.stringify({
        refresh: 'stored-refresh',
        user: { id: 2, username: 'staff', is_staff: true },
      }),
    )

    const store = await loadStore()

    expect(store.getAccessToken()).toBe('')
    expect(store.getRefreshToken()).toBe('stored-refresh')
    expect(store.getStoredUser()).toMatchObject({ username: 'staff', is_staff: true })
  })

  it('discards malformed entries instead of blocking the login screen', async () => {
    window.localStorage.setItem(AUTH_KEY, JSON.stringify({ token: 'legacy-token', user: {} }))

    const store = await loadStore()

    expect(store.getRefreshToken()).toBe('')
    expect(store.getStoredUser()).toBeNull()
  })

  it('keeps the identity when the refresh token rotates', async () => {
    const store = await loadStore()
    store.saveSession({
      access: 'a1',
      refresh: 'r1',
      user: { username: 'clienteA', is_staff: false },
    })

    store.setRefreshToken('r2')

    expect(store.getRefreshToken()).toBe('r2')
    expect(store.getStoredUser()).toMatchObject({ username: 'clienteA' })
    expect(store.getAccessToken()).toBe('a1')
  })

  it('clears the session silently on logout', async () => {
    const store = await loadStore()
    const listener = vi.fn()
    store.subscribeToSession(listener)
    store.saveSession({ access: 'a1', refresh: 'r1', user: { username: 'clienteA' } })

    store.clearSession()

    expect(store.getAccessToken()).toBe('')
    expect(store.getRefreshToken()).toBe('')
    expect(store.getStoredUser()).toBeNull()
    expect(window.localStorage.getItem(AUTH_KEY)).toBeNull()
    expect(listener).not.toHaveBeenCalled()
  })

  it('notifies once when the session expires', async () => {
    const store = await loadStore()
    const listener = vi.fn()
    store.subscribeToSession(listener)
    store.saveSession({ access: 'a1', refresh: 'r1', user: { username: 'clienteA' } })

    store.expireSession()

    expect(listener).toHaveBeenCalledWith('expired')
    expect(store.getRefreshToken()).toBe('')
  })
})
