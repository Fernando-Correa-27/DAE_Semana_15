import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import CatalogLayout from '../../components/CatalogLayout/CatalogLayout'
import CatalogSkeleton from '../../components/CatalogSkeleton/CatalogSkeleton'
import Button from '../../components/Button/Button'
import useAuth from '../../hooks/useAuth'
import { list } from '../../services/orderService'
import { normalizeApiError } from '../../utils/apiError'
import { unwrapList } from '../../utils/apiResponse'
import { UI_TEXT } from '../../utils/constants'
import { formatCurrency } from '../../utils/currency'

const DATE_FORMATTER = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** Purchase history of the signed-in user, using the server total. */
function OrdersPage() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [status, setStatus] = useState('loading')
  const [orders, setOrders] = useState([])
  const [error, setError] = useState(null)
  const [flash] = useState(() => location.state?.flash ?? '')

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const data = await list()
      setOrders(unwrapList(data).results)
      setError(null)
      setStatus('success')
    } catch (requestError) {
      setError(normalizeApiError(requestError))
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    load()
  }, [load])

  useEffect(() => {
    if (location.state?.flash) {
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate])

  return (
    <CatalogLayout>
      <section className="orders-page" aria-labelledby="orders-title">
        <header className="catalog-page__header">
          <div>
            <p className="catalog-page__eyebrow">{UI_TEXT.ORDERS_EYEBROW}</p>
            <h2 id="orders-title" className="catalog-page__title">
              {UI_TEXT.ORDERS_TITLE}
            </h2>
            <p className="catalog-page__subtitle">{UI_TEXT.ORDERS_SUBTITLE}</p>
          </div>
          <p className="orders-page__session">
            {UI_TEXT.ORDERS_USER} <strong>{user?.username}</strong>
          </p>
        </header>

        {flash && (
          <p className="orders-page__flash" role="status">
            {flash}
          </p>
        )}

        {status === 'loading' && <CatalogSkeleton />}

        {status === 'error' && (
          <div className="commerce-state" role="alert">
            <h3>{UI_TEXT.ORDERS_ERROR}</h3>
            <p>{error?.detail || UI_TEXT.CATALOG_ERROR_CONNECTION_MESSAGE}</p>
            <Button onClick={load}>{UI_TEXT.ORDERS_RETRY}</Button>
          </div>
        )}

        {status === 'success' && orders.length === 0 && (
          <div className="commerce-state">
            <h3>{UI_TEXT.ORDERS_EMPTY_TITLE}</h3>
            <p>{UI_TEXT.ORDERS_EMPTY_MESSAGE}</p>
            <Link to="/catalog" className="btn btn--primary btn--md">
              {UI_TEXT.ORDERS_EMPTY_ACTION}
            </Link>
          </div>
        )}

        {status === 'success' && orders.length > 0 && (
          <div className="orders-list">
            {orders.map((order) => (
              <article className="order-card" key={order.id}>
                <header className="order-card__header">
                  <div>
                    <p className="order-card__id">
                      {UI_TEXT.ORDERS_ORDER} #{order.id}
                    </p>
                    <p className="order-card__date">
                      {DATE_FORMATTER.format(new Date(order.created_at))}
                    </p>
                  </div>
                  <div className="order-card__summary">
                    <span className={`order-card__status order-card__status--${order.status}`}>
                      {order.status_display}
                    </span>
                    <p className="order-card__total">
                      <span>{UI_TEXT.ORDERS_TOTAL}</span>
                      <strong>{formatCurrency(order.total)}</strong>
                    </p>
                  </div>
                </header>

                <table className="order-lines">
                  <caption className="sr-only">{UI_TEXT.ORDERS_LINES}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{UI_TEXT.ORDERS_LINE_PRODUCT}</th>
                      <th scope="col">{UI_TEXT.ORDERS_LINE_QUANTITY}</th>
                      <th scope="col">{UI_TEXT.ORDERS_LINE_UNIT}</th>
                      <th scope="col">{UI_TEXT.ORDERS_LINE_TOTAL}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.product_name}</td>
                        <td>{item.quantity}</td>
                        <td>{formatCurrency(item.unit_price)}</td>
                        <td>{formatCurrency(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            ))}
          </div>
        )}
      </section>
    </CatalogLayout>
  )
}

export default OrdersPage
