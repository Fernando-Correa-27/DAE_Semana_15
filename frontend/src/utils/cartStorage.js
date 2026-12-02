import { STORAGE_KEYS } from './constants'

function normalizeItem(item) {
  if (!item || typeof item !== 'object') return null

  const id = Number(item.id)
  const price = Number(item.price)
  const stock = Number(item.stock)
  const quantity = Number(item.quantity)

  if (!Number.isInteger(id) || id <= 0) return null
  if (!Number.isFinite(price) || price < 0) return null
  if (!Number.isInteger(stock) || stock < 1) return null
  if (!Number.isInteger(quantity) || quantity < 1) return null
  if (typeof item.name !== 'string' || !item.name.trim()) return null

  return {
    id,
    name: item.name,
    price,
    stock,
    quantity: Math.min(quantity, stock),
    image: typeof item.image === 'string' ? item.image : '',
    categoryName: typeof item.categoryName === 'string' ? item.categoryName : '',
  }
}

/** Reads the cart defensively: corrupt or partial data becomes an empty cart. */
export function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.CART)
    if (!raw) return []

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    const byProduct = new Map()
    parsed.forEach((candidate) => {
      const item = normalizeItem(candidate)
      if (!item) return
      const current = byProduct.get(item.id)
      if (current) {
        current.quantity = Math.min(current.stock, current.quantity + item.quantity)
      } else {
        byProduct.set(item.id, item)
      }
    })

    return [...byProduct.values()]
  } catch {
    return []
  }
}

export function saveStoredCart(items) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(items))
  } catch {
    // Keep the in-memory cart working even when storage is full or blocked.
  }
}
