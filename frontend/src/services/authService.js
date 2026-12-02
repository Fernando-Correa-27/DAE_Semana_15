import apiClient, { refreshAccessToken } from './apiClient'

const AUTH_PATH = '/auth'

/** Token login kept behind this module so components never touch tokens. */
export async function login(credentials) {
  const { data } = await apiClient.post(`${AUTH_PATH}/token/`, credentials, {
    skipAuth: true,
    skipAuthRefresh: true,
  })
  return data
}

/** Silent session restore used on page reload. */
export async function refreshSession() {
  return refreshAccessToken()
}

/**
 * Blacklists the current refresh token. The request interceptor adds the
 * Authorization header and the refresh token body at send time.
 */
export async function logout() {
  await apiClient.post(`${AUTH_PATH}/logout/`, null)
}
