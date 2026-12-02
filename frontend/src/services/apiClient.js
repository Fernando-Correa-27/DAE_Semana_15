import axios from 'axios'

import {
  expireSession,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from './tokenStore'

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000/api'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(
  /\/+$/,
  '',
)

const sharedConfig = {
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: { Accept: 'application/json' },
}

/**
 * Single Axios instance for the whole application. Components and contexts
 * never build URLs or import Axios: they call the functions in services/.
 */
const apiClient = axios.create(sharedConfig)

/**
 * Separate client for the refresh endpoint. It has no interceptors on purpose:
 * a 401 while refreshing must fail once, never start another refresh.
 */
export const refreshClient = axios.create(sharedConfig)

const CREDENTIAL_PATHS = ['/auth/token/', '/auth/token/refresh/']

function isCredentialRequest(url = '') {
  return CREDENTIAL_PATHS.some((path) => url.includes(path))
}

apiClient.interceptors.request.use((config) => {
  if (config.skipAuth) return config

  // The logout body is read at send time: if a refresh rotated the token
  // between the first attempt and the retry, the retry must blacklist the
  // token that is actually current.
  if ((config.url ?? '').includes('/auth/logout/')) {
    config.data = { refresh: getRefreshToken() }
  }

  const access = getAccessToken()
  if (access && !isCredentialRequest(config.url)) {
    config.headers.Authorization = `Bearer ${access}`
  }

  return config
})

let refreshPromise = null

/**
 * Exchanges the stored refresh token for a new access token.
 *
 * Concurrent callers share one promise, so a page that fires several requests
 * at once rotates the refresh token only once. Rotation is enabled on the
 * server, therefore the new refresh token is stored as well.
 */
export function refreshAccessToken() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const refresh = getRefreshToken()
    if (!refresh) throw new Error('No refresh token available.')

    const { data } = await refreshClient.post('/auth/token/refresh/', { refresh })
    if (!data?.access) throw new Error('The refresh response did not include an access token.')

    setAccessToken(data.access)
    if (data.refresh) setRefreshToken(data.refresh)

    return data.access
  })().finally(() => {
    refreshPromise = null
  })

  return refreshPromise
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config
    const status = error?.response?.status

    const cannotRetry =
      status !== 401 ||
      !original ||
      original.skipAuthRefresh === true ||
      isCredentialRequest(original.url)

    if (cannotRetry) return Promise.reject(error)

    if (original._retried) {
      expireSession()
      return Promise.reject(error)
    }

    original._retried = true

    try {
      const access = await refreshAccessToken()
      original.headers = { ...original.headers, Authorization: `Bearer ${access}` }
      return apiClient(original)
    } catch {
      expireSession()
      return Promise.reject(error)
    }
  },
)

export default apiClient
