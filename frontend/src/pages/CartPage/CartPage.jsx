import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CatalogLayout from '../../components/CatalogLayout/CatalogLayout'
import Button from '../../components/Button/Button'
import useAuth from '../../hooks/useAuth'
import useCart from '../../hooks/useCart'
import { create } from '../../services/orderService'
import { normalizeApiError } from '../../utils/apiError'
import { UI_TEXT } from '../../utils/constants'
import { formatCurrency } from '../../utils/currency'

/** Cart screen: provisional client total, server-confirmed order on submit. */
function CartPage() {
  const { items, total, updateQuantity, removeItem, clearCart } = useCart()
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apiError, setApiError] = useState(null)

  const handleConfirm = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/cart' } } })
      return
    }

    setIsSubmitting(true)
    setApiError(null)

    try {
      const order = await create(items)
      clearCart()
      navigate('/orders', {
        state: {
          flash: `${UI_TEXT.ORDERS_CREATED} Pedido #${order.id} · ${formatCurrency(order.total)}`,
        },
      })
    } catch (requestError) {
      setApiError(normalizeApiError(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const errorMessage = apiError
    ? apiError.kind === 'network'
      ? UI_TEXT.LOGIN_NETWORK_ERROR
      : apiError.detail || UI_TEXT.CART_ERROR
    : ''

  return (
    <CatalogLayout>
      <section className="cart-page" aria-labelledby="cart-title">
        <header className="catalog-page__header">
          <div>
            <p className="catalog-page__eyebrow">{UI_TEXT.CART_EYEBROW}</p>
            <h2 id="cart-title" className="catalog-page__title">
              {UI_TEXT.CART_TITLE}
            </h2>
            <p className="catalog-page__subtitle">{UI_TEXT.CART_SUBTITLE}</p>
          </div>
          <Link to="/catalog" className="btn btn--secondary btn--md">
            {UI_TEXT.PRODUCT_DETAIL_BACK}
          </Link>
        </header>

        {items.length === 0 ? (
          <div className="commerce-state">
            <h3>{UI_TEXT.CART_EMPTY_TITLE}</h3>
            <p>{UI_TEXT.CART_EMPTY_MESSAGE}</p>
            <Link to="/catalog" className="btn btn--primary btn--md">
              {UI_TEXT.CART_EMPTY_ACTION}
            </Link>
          </div>
        ) : (
          <div className="cart-page__layout">
            <div className="cart-table" role="table" aria-label={UI_TEXT.CART_TITLE}>
              <div className="cart-table__head" role="row">
                <span role="columnheader">{UI_TEXT.CART_PRODUCT}</span>
                <span role="columnheader">{UI_TEXT.CART_PRICE}</span>
                <span role="columnheader">{UI_TEXT.CART_QUANTITY}</span>
                <span role="columnheader">{UI_TEXT.CART_SUBTOTAL}</span>
                <span role="columnheader" aria-label={UI_TEXT.CART_REMOVE} />
              </div>

              {items.map((item) => (
                <div className="cart-table__row" role="row" key={item.id}>
                  <div className="cart-line" role="cell">
                    {item.image ? (
                      <img className="cart-line__image" src={item.image} alt="" />
                    ) : (
                      <span className="cart-line__fallback" aria-hidden="true">
                        {item.name.charAt(0)}
                      </span>
                    )}
                    <div>
                      <Link to={`/catalog/${item.id}`} className="cart-line__name">
                        {item.name}
                      </Link>
                      <p className="cart-line__meta">{item.categoryName}</p>
                    </div>
                  </div>
                  <span role="cell">{formatCurrency(item.price)}</span>
                  <div className="cart-quantity" role="cell">
                    <button
                      type="button"
                      aria-label="Disminuir cantidad"
                      disabled={item.quantity <= 1}
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                    >
                      −
                    </button>
                    <input
                      aria-label={`${UI_TEXT.CART_QUANTITY}: ${item.name}`}
                      type="number"
                      min="1"
                      max={item.stock}
                      value={item.quantity}
                      onChange={(event) => {
                        if (event.target.value !== '') {
                          updateQuantity(item.id, Number(event.target.value))
                        }
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Aumentar cantidad"
                      disabled={item.quantity >= item.stock}
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <strong role="cell">{formatCurrency(item.price * item.quantity)}</strong>
                  <button
                    type="button"
                    className="cart-table__remove"
                    onClick={() => removeItem(item.id)}
                  >
                    {UI_TEXT.CART_REMOVE}
                  </button>
                </div>
              ))}
            </div>

            <aside className="cart-summary">
              <h3>{UI_TEXT.CART_TOTAL}</h3>
              <p className="cart-summary__total">{formatCurrency(total)}</p>
              <p className="cart-summary__note">{UI_TEXT.CART_TOTAL_NOTE}</p>

              {errorMessage && (
                <p className="cart-summary__error" role="alert">
                  {errorMessage}
                </p>
              )}

              <Button fullWidth disabled={isSubmitting} onClick={handleConfirm}>
                {isSubmitting
                  ? UI_TEXT.CART_CONFIRMING
                  : isAuthenticated
                    ? UI_TEXT.CART_CONFIRM
                    : UI_TEXT.CART_LOGIN_TO_CONFIRM}
              </Button>
            </aside>
          </div>
        )}
      </section>
    </CatalogLayout>
  )
}

export default CartPage
