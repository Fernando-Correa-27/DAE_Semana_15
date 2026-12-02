import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_KEY = 'dae.auth'

function ok(config, data = {}) {
  return Promise.resolve({
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    request: {},
  })
}

function fail(config, status, data = {}) {
  const error = new Error(`Request failed with status code ${status}`)
  error.config = config
  error.response = {
    data,
    status,
    statusText: '',
    headers: {},
    config,
    request: {},
  }
  return Promise.reject(error)
}

async function loadClient() {
  vi.resetModules()
  const tokenStore = await import('./tokenStore')
  const clientModule = await import('./apiClient')
  return {
    tokenStore,
    apiClient: clientModule.default,
    refreshClient: clientModule.refreshClient,
  }
}

function saveSession(tokenStore, overrides = {}) {
  tokenStore.saveSession({
    access: 'old-access',
    refresh: 'old-refresh',
    user: { id: 1, username: 'clienteA', is_staff: false },
    ...overrides,
  })
}

describe('apiClient', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('adds the Bearer header to protected requests', async () => {
    const { apiClient, tokenStore } = await loadClient()
    saveSession(tokenStore)

    let authorization = ''
    apiClient.defaults.adapter = (config) => {
      authorization = config.headers.Authorization
      return ok(config, { count: 0, results: [] })
    }

    await apiClient.get('/orders/')

    expect(authorization).toBe('Bearer old-access')
  })

  it('never sends a token to the login or refresh endpoints', async () => {
    const { apiClient, tokenStore } = await loadClient()
    saveSession(tokenStore)

    const headers = []
    apiClient.defaults.adapter = (config) => {
      headers.push(config.headers.Authorization)
      return ok(config, {})
    }

    await apiClient.post('/auth/token/', { username: 'clienteA' })
    await apiClient.post('/auth/token/refresh/', { refresh: 'old-refresh' })

    expect(headers).toEqual([undefined, undefined])
  })

  it('refreshes once and retries both concurrent requests', async () => {
    const { apiClient, refreshClient, tokenStore } = await loadClient()
    saveSession(tokenStore)

    let refreshCalls = 0
    let productCalls = 0

    refreshClient.defaults.adapter = (config) => {
      refreshCalls += 1
      expect(JSON.parse(config.data)).toEqual({ refresh: 'old-refresh' })
      return ok(config, { access: 'new-access', refresh: 'new-refresh' })
    }

    apiClient.defaults.adapter = (config) => {
      productCalls += 1
      if (config.headers.Authorization === 'Bearer new-access') return ok(config, { ok: true })
      return fail(config, 401, { detail: 'Token is invalid or expired' })
    }

    const [first, second] = await Promise.all([
      apiClient.get('/orders/'),
      apiClient.get('/orders/'),
    ])

    expect(first.data).toEqual({ ok: true })
    expect(second.data).toEqual({ ok: true })
    expect(refreshCalls).toBe(1)
    expect(productCalls).toBe(4)
    expect(tokenStore.getAccessToken()).toBe('new-access')
    expect(tokenStore.getRefreshToken()).toBe('new-refresh')
  })

  it('expires the session when the refresh token is rejected', async () => {
    const { apiClient, refreshClient, tokenStore } = await loadClient()
    saveSession(tokenStore)

    refreshClient.defaults.adapter = (config) => fail(config, 401, { detail: 'Token is invalid' })
    apiClient.defaults.adapter = (config) => fail(config, 401, { detail: 'Token is invalid' })

    const listener = vi.fn()
    tokenStore.subscribeToSession(listener)

    await expect(apiClient.get('/orders/')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(tokenStore.getAccessToken()).toBe('')
    expect(tokenStore.getRefreshToken()).toBe('')
    expect(window.localStorage.getItem(AUTH_KEY)).toBeNull()
    expect(listener).toHaveBeenCalledWith('expired')
  })

  it('retries a protected request only once', async () => {
    const { apiClient, refreshClient, tokenStore } = await loadClient()
    saveSession(tokenStore)

    let refreshCalls = 0
    let productCalls = 0

    refreshClient.defaults.adapter = (config) => {
      refreshCalls += 1
      return ok(config, { access: 'new-access', refresh: 'new-refresh' })
    }
    apiClient.defaults.adapter = (config) => {
      productCalls += 1
      return fail(config, 401, { detail: 'Token is invalid' })
    }

    const listener = vi.fn()
    tokenStore.subscribeToSession(listener)

    await expect(apiClient.get('/orders/')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(refreshCalls).toBe(1)
    expect(productCalls).toBe(2)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('sends the current refresh token when logging out', async () => {
    const { apiClient, tokenStore } = await loadClient()
    saveSession(tokenStore, { refresh: 'refresh-at-send-time' })

    let body
    apiClient.defaults.adapter = (config) => {
      body = JSON.parse(config.data)
      return ok(config, {})
    }

    await apiClient.post('/auth/logout/', null)

    expect(body).toEqual({ refresh: 'refresh-at-send-time' })
  })
})
