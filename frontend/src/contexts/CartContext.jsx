import { useCallback, useEffect, useMemo, useReducer } from 'react'
import PropTypes from 'prop-types'

import { readStoredCart, saveStoredCart } from '../utils/cartStorage'
import { CartContext } from './cartContext'

function toCartItem(product, quantity) {
  const stock = Number(product.stock)
  const requested = Number(quantity)

  if (!Number.isFinite(stock) || stock < 1) return null
  if (!Number.isFinite(requested) || requested < 1) return null

  return {
    id: product.id,
    name: product.name,
    price: Number(product.price),
    stock,
    quantity: Math.min(Math.floor(requested), stock),
    image: product.image ?? '',
    categoryName: product.category?.name ?? '',
  }
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const incoming = toCartItem(action.product, action.quantity)
      if (!incoming) return state

      const existing = state.find((item) => item.id === incoming.id)
      if (!existing) return [...state, incoming]

      return state.map((item) =>
        item.id === incoming.id
          ? {
              ...item,
              stock: incoming.stock,
              price: incoming.price,
              quantity: Math.min(item.stock, item.quantity + incoming.quantity),
            }
          : item,
      )
    }

    case 'SET_QUANTITY': {
      return state.flatMap((item) => {
        if (item.id !== action.productId) return [item]

        const quantity = Math.floor(Number(action.quantity))
        if (!Number.isFinite(quantity) || quantity <= 0) return []
        return [{ ...item, quantity: Math.min(quantity, item.stock) }]
      })
    }

    case 'REMOVE':
      return state.filter((item) => item.id !== action.productId)

    case 'CLEAR':
      return []

    default:
      return state
  }
}

/**
 * One shared cart for every screen. It is client state because a cart is
 * tentative until the server confirms the order; localStorage makes it survive
 * a reload without giving the server a half-finished purchase.
 */
export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(cartReducer, undefined, readStoredCart)

  useEffect(() => {
    saveStoredCart(items)
  }, [items])

  const addItem = useCallback((product, quantity = 1) => {
    dispatch({ type: 'ADD', product, quantity })
  }, [])

  const updateQuantity = useCallback((productId, quantity) => {
    dispatch({ type: 'SET_QUANTITY', productId, quantity })
  }, [])

  const removeItem = useCallback((productId) => {
    dispatch({ type: 'REMOVE', productId })
  }, [])

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR' })
  }, [])

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [items],
  )

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  )

  const value = useMemo(
    () => ({
      items,
      total,
      itemCount,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    }),
    [addItem, clearCart, itemCount, items, removeItem, total, updateQuantity],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

CartProvider.propTypes = {
  children: PropTypes.node,
}
