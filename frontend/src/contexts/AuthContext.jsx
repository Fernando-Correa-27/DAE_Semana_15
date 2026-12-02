import { useCallback, useMemo, useState } from 'react'
import PropTypes from 'prop-types'

import { login as loginRequest, logout as logoutRequest } from '../services/authService'
import {
  clearAuthSession,
  readAuthSession,
  saveAuthSession,
} from '../utils/authStorage'
import { AuthContext } from './authContext'

/**
 * Holds identity and token from the first render. Reloading restores the
 * session from localStorage and never re-fetches the identity on each page.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readAuthSession())

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials)
    const nextSession = { token: data.token, user: data.user }
    saveAuthSession(nextSession)
    setSession(nextSession)
    return nextSession
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } catch {
      // Local logout must win even when the token no longer reaches the API.
    } finally {
      clearAuthSession()
      setSession(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? '',
      isAuthenticated: Boolean(session?.token),
      login,
      logout,
    }),
    [login, logout, session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

AuthProvider.propTypes = {
  children: PropTypes.node,
}
