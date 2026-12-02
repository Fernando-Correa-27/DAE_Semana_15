import { useCallback, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'

import {
  login as loginRequest,
  logout as logoutRequest,
  refreshSession,
} from '../services/authService'
import {
  clearSession,
  getRefreshToken,
  getStoredUser,
  saveSession,
  subscribeToSession,
} from '../services/tokenStore'
import { AuthContext } from './authContext'

/**
 * Holds the public identity of the session. Tokens never live in React state:
 * the access token stays in memory inside tokenStore and the refresh token in
 * storage, so a page reload restores the session through one silent refresh.
 */
export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [user, setUser] = useState(() => getStoredUser())
  const [isReady, setIsReady] = useState(() => !getRefreshToken())

  useEffect(() => {
    if (!getRefreshToken()) return undefined

    let active = true

    refreshSession()
      .catch(() => {
        if (!active) return
        clearSession()
        setUser(null)
      })
      .finally(() => {
        if (active) setIsReady(true)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(
    () =>
      subscribeToSession((reason) => {
        setUser(null)

        if (reason !== 'expired') return

        const currentPath = `${window.location.pathname}${window.location.search}`
        if (!currentPath.startsWith('/login')) {
          navigate(`/login?next=${encodeURIComponent(currentPath)}&expired=1`, { replace: true })
        }
      }),
    [navigate],
  )

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials)
    saveSession({ access: data.access, refresh: data.refresh, user: data.user })
    const nextUser = getStoredUser()
    setUser(nextUser)
    return nextUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } catch {
      // Local logout must win even when the token no longer reaches the API.
    } finally {
      clearSession()
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isReady,
      isStaff: Boolean(user?.is_staff),
      login,
      logout,
    }),
    [isReady, login, logout, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

AuthProvider.propTypes = {
  children: PropTypes.node,
}
