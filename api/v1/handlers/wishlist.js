// app/v1/handlers/wishlist.js
const Wishlist = require('../models/wishlist')
const Product = require('../models/product')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| HELPER — get or create wishlist
|--------------------------------------------------------------------------
*/
const getOrCreateWishlist = async (userId) => {
  let list = await Wishlist.findOne({ user: userId }).populate('products')
  if (!list) {
    list = await Wishlist.create({ user: userId, products: [] })
    list = await list.populate('products')
  }
  return list
}

/*
|--------------------------------------------------------------------------
| GET MY WISHLIST
|--------------------------------------------------------------------------
| Returns full product data + ids (frontend needs both)
*/
const getMyWishlist = async (req, res) => {
  try {
    const list = await getOrCreateWishlist(req.user.userId)

    // Filter out inactive products, keep order
    const products = list.products
      .filter((p) => p && p.isActive)
      .map((p) => p.toAPI())

    return sendSuccessResponseData(res, 'Wishlist retrieved', {
      wishlist: {
        products,
        productIds: products.map((p) => p.id),
        count: products.length,
      },
    })
  } catch (error) {
    console.error('Get wishlist error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| TOGGLE — add if missing, remove if present
|--------------------------------------------------------------------------
| Body: { productId }
| This matches frontend `wishlist.toggle()` behavior
*/
const toggleWishlist = async (req, res) => {
  try {
    const { productId } = req.body

    if (!productId) {
      return sendBadRequestResponse(res, 'productId is required')
    }

    const product = await Product.findOne({ _id: productId, isActive: true })
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    const list = await Wishlist.findOne({ user: req.user.userId }) || new Wishlist({ user: req.user.userId, products: [] })

    const idx = list.products.findIndex((id) => id.toString() === productId)

    let added
    if (idx === -1) {
      list.products.push(product._id)
      added = true
    } else {
      list.products.splice(idx, 1)
      added = false
    }

    list.updatedAt = new Date()
    await list.save()
    await list.populate('products')

    return sendSuccessResponseData(
      res,
      added ? 'Added to wishlist' : 'Removed from wishlist',
      {
        added,
        wishlist: {
          productIds: list.products.filter((p) => p && p.isActive).map((p) => p._id.toString()),
          count: list.products.filter((p) => p && p.isActive).length,
        },
      }
    )
  } catch (error) {
    console.error('Toggle wishlist error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADD TO WISHLIST (explicit, no toggle)
|--------------------------------------------------------------------------
*/
const addToWishlist = async (req, res) => {
  try {
    const { productId } = req.body
    if (!productId) return sendBadRequestResponse(res, 'productId required')

    const product = await Product.findOne({ _id: productId, isActive: true })
    if (!product) return sendNotFoundResponse(res, 'Product not found')

    const list = await Wishlist.findOneAndUpdate(
      { user: req.user.userId },
      { $addToSet: { products: product._id }, $set: { updatedAt: new Date() } },
      { upsert: true, new: true }
    )

    return sendSuccessResponseData(res, 'Added to wishlist', {
      wishlist: list.toAPI(),
    })
  } catch (error) {
    console.error('Add to wishlist error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| REMOVE FROM WISHLIST
|--------------------------------------------------------------------------
*/
const removeFromWishlist = async (req, res) => {
  try {
    const { productId } = req.body
    if (!productId) return sendBadRequestResponse(res, 'productId required')

    const list = await Wishlist.findOneAndUpdate(
      { user: req.user.userId },
      { $pull: { products: productId }, $set: { updatedAt: new Date() } },
      { new: true }
    )

    if (!list) {
      return sendSuccessResponseData(res, 'Removed from wishlist', { wishlist: { productIds: [], count: 0 } })
    }

    return sendSuccessResponseData(res, 'Removed from wishlist', {
      wishlist: list.toAPI(),
    })
  } catch (error) {
    console.error('Remove from wishlist error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CLEAR WISHLIST
|--------------------------------------------------------------------------
*/
const clearWishlist = async (req, res) => {
  try {
    await Wishlist.findOneAndUpdate(
      { user: req.user.userId },
      { $set: { products: [], updatedAt: new Date() } }
    )
    return sendSuccessResponseData(res, 'Wishlist cleared', { wishlist: { productIds: [], count: 0 } })
  } catch (error) {
    console.error('Clear wishlist error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getMyWishlist,
  toggleWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
}