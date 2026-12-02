import apiClient from './apiClient'

const ORDERS_PATH = '/orders/'

export async function list() {
  const { data } = await apiClient.get(ORDERS_PATH)
  return data
}

export async function getById(orderId) {
  const { data } = await apiClient.get(`${ORDERS_PATH}${orderId}/`)
  return data
}

/**
 * Sends only ids and quantities. Prices, totals and stock are decided by the
 * server; the cart object never becomes part of the request body.
 */
export async function create(items) {
  const payload = {
    items: items.map((item) => ({
      product_id: item.productId ?? item.id,
      quantity: item.quantity,
    })),
  }
  const { data } = await apiClient.post(ORDERS_PATH, payload)
  return data
}
