import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CatalogLayout from '../../components/CatalogLayout/CatalogLayout'
import CatalogError from '../../components/CatalogError/CatalogError'
import Button from '../../components/Button/Button'
import useCart from '../../hooks/useCart'
import useProduct from '../../hooks/useProduct'
import { formatCurrency } from '../../utils/currency'
import { UI_TEXT } from '../../utils/constants'

/** Public page with the full product information and the add-to-cart action. */
function ProductDetailPage() {
  const { id } = useParams()
  const productId = Number(id)
  const { status, product, error, reload } = useProduct(productId)
  const { addItem } = useCart()
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setQuantity(1)
    // oxlint-disable-next-line react/set-state-in-effect
    setAdded(false)
  }, [productId])

  const handleAdd = () => {
    if (!product || product.stock < 1) return
    addItem(product, quantity)
    setAdded(true)
  }

  return (
    <CatalogLayout>
      <section className="product-detail" aria-labelledby="product-detail-title">
        <Link to="/catalog" className="product-detail__back">
          ← {UI_TEXT.PRODUCT_DETAIL_BACK}
        </Link>

        {status === 'loading' && (
          <div className="commerce-state" role="status" aria-live="polite">
            {UI_TEXT.PRODUCT_DETAIL_LOADING}
          </div>
        )}

        {status === 'error' && error?.status === 404 && (
          <div className="commerce-state">
            <h2>{UI_TEXT.PRODUCT_DETAIL_NOT_FOUND}</h2>
            <Link to="/catalog" className="btn btn--secondary btn--md">
              {UI_TEXT.PRODUCT_DETAIL_BACK}
            </Link>
          </div>
        )}

        {status === 'error' && error?.status !== 404 && (
          <CatalogError error={error} onRetry={reload} />
        )}

        {status === 'success' && product && (
          <article className="product-detail__card">
            <div className="product-detail__media">
              {product.image ? (
                <img src={product.image} alt={`${UI_TEXT.CATALOG_IMAGE_ALT} ${product.name}`} />
              ) : (
                <div className="product-detail__fallback" aria-hidden="true">
                  {product.name.charAt(0)}
                </div>
              )}
            </div>

            <div className="product-detail__body">
              <p className="catalog-page__eyebrow">{product.category?.name}</p>
              <h2 id="product-detail-title" className="product-detail__title">
                {product.name}
              </h2>
              <p className="product-detail__description">{product.description}</p>

              <dl className="product-detail__facts">
                <div>
                  <dt>{UI_TEXT.CATALOG_PRICE}</dt>
                  <dd>{formatCurrency(product.price)}</dd>
                </div>
                <div>
                  <dt>{UI_TEXT.CATALOG_STOCK}</dt>
                  <dd>
                    {product.stock} {UI_TEXT.CATALOG_STOCK_UNITS}
                  </dd>
                </div>
              </dl>

              <div className="product-detail__purchase">
                <label className="product-detail__quantity-label" htmlFor="product-quantity">
                  {UI_TEXT.PRODUCT_DETAIL_QUANTITY}
                </label>
                <input
                  id="product-quantity"
                  className="form-control product-detail__quantity"
                  type="number"
                  min="1"
                  max={product.stock}
                  value={quantity}
                  disabled={product.stock < 1}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    if (Number.isFinite(next) && next > 0) {
                      setQuantity(Math.min(next, product.stock))
                    }
                  }}
                />
                <Button
                  onClick={handleAdd}
                  disabled={product.stock < 1}
                  className="product-detail__add"
                >
                  {product.stock < 1
                    ? UI_TEXT.PRODUCT_DETAIL_OUT_OF_STOCK
                    : UI_TEXT.PRODUCT_DETAIL_ADD}
                </Button>
              </div>

              {added && (
                <p className="product-detail__feedback" role="status">
                  {UI_TEXT.PRODUCT_DETAIL_ADDED}{' '}
                  <Link to="/cart">{UI_TEXT.PRODUCT_DETAIL_CART}</Link>
                </p>
              )}
            </div>
          </article>
        )}
      </section>
    </CatalogLayout>
  )
}

export default ProductDetailPage
