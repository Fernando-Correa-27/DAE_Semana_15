import PropTypes from 'prop-types'
import { Link, Navigate, useLocation } from 'react-router-dom'

import CatalogLayout from '../CatalogLayout/CatalogLayout'
import useAuth from '../../hooks/useAuth'
import { UI_TEXT } from '../../utils/constants'
import '../../pages/CatalogPage/CatalogPage.css'

/**
 * Management routes are for shop staff only. The guard is a convenience: the
 * API rejects a write from any other account with a 403 regardless of what the
 * browser renders.
 */
function RequireStaff({ children }) {
  const { isAuthenticated, isStaff, isReady } = useAuth()
  const location = useLocation()

  if (!isReady) return null

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!isStaff) {
    return (
      <CatalogLayout>
        <section className="catalog-page" aria-labelledby="staff-only-title">
          <div className="catalog-page__empty">
            <p className="catalog-page__eyebrow">{UI_TEXT.STAFF_ONLY_EYEBROW}</p>
            <h2 id="staff-only-title">{UI_TEXT.STAFF_ONLY_TITLE}</h2>
            <p>{UI_TEXT.STAFF_ONLY_MESSAGE}</p>
            <Link to="/catalog" className="btn btn--primary btn--md">
              {UI_TEXT.STAFF_ONLY_ACTION}
            </Link>
          </div>
        </section>
      </CatalogLayout>
    )
  }

  return children
}

RequireStaff.propTypes = {
  children: PropTypes.node.isRequired,
}

export default RequireStaff
