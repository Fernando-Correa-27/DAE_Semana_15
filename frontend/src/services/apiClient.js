import axios from 'axios'

import { clearAuthSession, getStoredToken } from '../utils/authStorage'

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000/api'

const baseURL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '')

/**
 * Single Axios instance for the whole application. Components and contexts
 * never build URLs or import Axios: they call the functions in services/.
 */
const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  headers: { Accept: 'application/json' },
})

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers.Authorization = `Token ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = error?.config?.url ?? ''
    const isLoginRequest = url.includes('/auth/login/')
    const skipRedirect = error?.config?.skipAuthRedirect === true

    if (status === 401 && !isLoginRequest && !skipRedirect) {
      clearAuthSession()
      const currentPath = `${window.location.pathname}${window.location.search}`
      if (!currentPath.startsWith('/login')) {
        window.location.assign(`/login?next=${encodeURIComponent(currentPath)}`)
      }
    }

    return Promise.reject(error)
  },
)

export default apiClient
