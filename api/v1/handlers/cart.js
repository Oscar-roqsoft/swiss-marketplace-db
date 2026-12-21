// app/v1/handlers/cart.js
const Cart = require('../models/cart')
const Product = require('../models/product')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| HELPER: get or create cart for user
|--------------------------------------------------------------------------
*/
const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ user: userId }).populate('items.product')
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] })
    cart = await cart.populate('items.product')
  }
  return cart
}

/*
|--------------------------------------------------------------------------
| GET MY CART
|--------------------------------------------------------------------------
*/
const getMyCart = async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.userId)
    return sendSuccessResponseData(res, 'Cart retrieved', { cart: cart.toAPI() })
  } catch (error) {
    console.error('Get cart error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADD ITEM TO CART
|--------------------------------------------------------------------------
| Body: { productId, quantity, color?, size? }
*/
const addToCart = async (req, res) => {
  try {
    const { productId, quantity = 1, color = null, size = null } = req.body

    if (!productId) {
      return sendBadRequestResponse(res, 'productId is required')
    }

    const product = await Product.findOne({ _id: productId, isActive: true })
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    if (product.stock < quantity) {
      return sendBadRequestResponse(res, 'Insufficient stock')
    }

    const cart = await getOrCreateCart(req.user.userId)

    // Check if same product+variant already in cart
    const existing = cart.items.find(
      (it) =>
        it.product._id.toString() === productId &&
        (it.color || null) === (color || null) &&
        (it.size || null) === (size || null)
    )

    if (existing) {
      const newQty = existing.quantity + quantity
      if (newQty > product.stock) {
        return sendBadRequestResponse(res, 'Insufficient stock for that quantity')
      }
      existing.quantity = newQty
    } else {
      cart.items.push({
        product: product._id,
        quantity,
        color: color || null,
        size: size || null,
        priceAtAdd: product.price,
      })
    }

    await cart.save()
    await cart.populate('items.product')

    return sendSuccessResponseData(res, 'Added to cart', { cart: cart.toAPI() })
  } catch (error) {
    console.error('Add to cart error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE QUANTITY
|--------------------------------------------------------------------------
| Body: { productId, quantity, color?, size? }
| quantity = 0 removes the item
*/
const updateCartItem = async (req, res) => {
  try {
    const { productId, quantity, color = null, size = null } = req.body

    if (!productId || quantity === undefined) {
      return sendBadRequestResponse(res, 'productId and quantity required')
    }

    const cart = await getOrCreateCart(req.user.userId)

    const idx = cart.items.findIndex(
      (it) =>
        it.product._id.toString() === productId &&
        (it.color || null) === (color || null) &&
        (it.size || null) === (size || null)
    )

    if (idx === -1) {
      return sendNotFoundResponse(res, 'Item not in cart')
    }

    if (quantity <= 0) {
      cart.items.splice(idx, 1)
    } else {
      const product = await Product.findById(productId)
      if (product && quantity > product.stock) {
        return sendBadRequestResponse(res, 'Insufficient stock')
      }
      cart.items[idx].quantity = quantity
    }

    await cart.save()
    await cart.populate('items.product')

    return sendSuccessResponseData(res, 'Cart updated', { cart: cart.toAPI() })
  } catch (error) {
    console.error('Update cart error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| REMOVE ITEM
|--------------------------------------------------------------------------
*/
const removeFromCart = async (req, res) => {
  try {
    const { productId, color = null, size = null } = req.body

    if (!productId) {
      return sendBadRequestResponse(res, 'productId required')
    }

    const cart = await getOrCreateCart(req.user.userId)

    cart.items = cart.items.filter(
      (it) =>
        !(
          it.product._id.toString() === productId &&
          (it.color || null) === (color || null) &&
          (it.size || null) === (size || null)
        )
    )

    await cart.save()
    await cart.populate('items.product')

    return sendSuccessResponseData(res, 'Item removed', { cart: cart.toAPI() })
  } catch (error) {
    console.error('Remove from cart error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CLEAR CART
|--------------------------------------------------------------------------
*/
const clearCart = async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.userId)
    cart.items = []
    await cart.save()
    return sendSuccessResponseData(res, 'Cart cleared', { cart: cart.toAPI() })
  } catch (error) {
    console.error('Clear cart error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getMyCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
}