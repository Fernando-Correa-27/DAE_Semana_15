import PropTypes from 'prop-types'
import { Navigate, useLocation } from 'react-router-dom'

import useAuth from '../../hooks/useAuth'

/** Client-side guard; the API still enforces authentication on every request. */
function RequireAuth({ children }) {
  const { isAuthenticated, isReady } = useAuth()
  const location = useLocation()

  // Until the silent refresh finishes there is no access token yet, so a
  // reload of a private route must wait instead of bouncing to the login form.
  if (!isReady) return null

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

RequireAuth.propTypes = {
  children: PropTypes.node.isRequired,
}

export default RequireAuth
