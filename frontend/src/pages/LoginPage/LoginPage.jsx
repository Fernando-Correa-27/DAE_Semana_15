import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import CatalogLayout from '../../components/CatalogLayout/CatalogLayout'
import Button from '../../components/Button/Button'
import useAuth from '../../hooks/useAuth'
import { normalizeApiError } from '../../utils/apiError'
import { UI_TEXT } from '../../utils/constants'

function resolveTarget(location) {
  const from = location.state?.from
  if (from?.pathname) {
    return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
  }

  const next = new URLSearchParams(location.search).get('next')
  return next?.startsWith('/') ? next : '/catalog'
}

/** Controlled login form backed by the token endpoint. */
function LoginPage() {
  const { isAuthenticated, isReady, login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const target = resolveTarget(location)
  const sessionExpired = new URLSearchParams(location.search).get('expired') === '1'

  useEffect(() => {
    if (isReady && isAuthenticated) {
      navigate(target, { replace: true })
    }
  }, [isAuthenticated, isReady, navigate, target])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!username.trim() || !password) {
      setError(UI_TEXT.LOGIN_INVALID)
      return
    }

    setIsSubmitting(true)
    try {
      await login({ username: username.trim(), password })
      navigate(target, { replace: true })
    } catch (requestError) {
      const normalized = normalizeApiError(requestError)
      if (normalized.kind === 'network') {
        setError(UI_TEXT.LOGIN_NETWORK_ERROR)
      } else if (normalized.status === 401) {
        setError(UI_TEXT.LOGIN_INVALID)
      } else if (normalized.status === 429) {
        setError(UI_TEXT.LOGIN_THROTTLED)
      } else {
        setError(normalized.detail || UI_TEXT.LOGIN_INVALID)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <CatalogLayout>
      <section className="auth-page" aria-labelledby="login-title">
        <div className="auth-page__card">
          <p className="catalog-page__eyebrow">{UI_TEXT.LOGIN_EYEBROW}</p>
          <h2 id="login-title" className="auth-page__title">
            {UI_TEXT.LOGIN_TITLE}
          </h2>
          <p className="auth-page__subtitle">{UI_TEXT.LOGIN_SUBTITLE}</p>

          {sessionExpired && (
            <p className="auth-form__notice" role="status">
              {UI_TEXT.LOGIN_EXPIRED}
            </p>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="login-username">
                {UI_TEXT.LOGIN_USERNAME}
              </label>
              <input
                id="login-username"
                className="form-control"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                placeholder={UI_TEXT.LOGIN_USERNAME_PLACEHOLDER}
                onChange={(event) => {
                  setUsername(event.target.value)
                  setError('')
                }}
                autoFocus
              />
            </div>

            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="login-password">
                {UI_TEXT.LOGIN_PASSWORD}
              </label>
              <input
                id="login-password"
                className="form-control"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                placeholder={UI_TEXT.LOGIN_PASSWORD_PLACEHOLDER}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setError('')
                }}
              />
            </div>

            {error && (
              <p className="auth-form__error" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting ? UI_TEXT.LOGIN_SUBMITTING : UI_TEXT.LOGIN_SUBMIT}
            </Button>
          </form>
        </div>
      </section>
    </CatalogLayout>
  )
}

export default LoginPage
