import apiClient from './apiClient'

const AUTH_PATH = '/auth'

/** Token login kept behind this module so week 15 only changes this boundary. */
export async function login(credentials) {
  const { data } = await apiClient.post(`${AUTH_PATH}/login/`, credentials)
  return data
}

export async function logout() {
  await apiClient.post(`${AUTH_PATH}/logout/`, null, { skipAuthRedirect: true })
}
