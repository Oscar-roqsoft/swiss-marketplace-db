// app/v1/handlers/review.js
const mongoose = require('mongoose')
const Review = require('../models/review')
const Product = require('../models/product')
const Order = require('../models/order')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| HELPER — recalculate product rating + count
|--------------------------------------------------------------------------
| Called after any review create/update/delete
*/
const recalcProductRating = async (productId) => {
  const stats = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(productId), isHidden: false } },
    {
      $group: {
        _id: null,
        avg: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ])

  const rating = stats[0]?.avg || 0
  const count = stats[0]?.count || 0

  await Product.updateOne(
    { _id: productId },
    { $set: { rating: Math.round(rating * 10) / 10, reviewsCount: count } }
  )
}

/*
|--------------------------------------------------------------------------
| HELPER — check if user purchased this product
|--------------------------------------------------------------------------
| Sets `verified` flag on the review
*/
const hasPurchased = async (userId, productId) => {
  const found = await Order.findOne({
    user: userId,
    status: 'delivered',
    paymentStatus: 'paid',
    'items.product': productId,
  }).select('_id')
  return !!found
}

/*
|--------------------------------------------------------------------------
| GET REVIEWS FOR PRODUCT (public)
|--------------------------------------------------------------------------
| Query: sort (recent|helpful|rating-high|rating-low), page, limit
*/
const getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params
    const { sort = 'recent', page = 1, limit = 10 } = req.query

    const filter = { product: productId, isHidden: false }

    let sortBy = { createdAt: -1 }
    if (sort === 'helpful') sortBy = { helpful: -1, createdAt: -1 }
    if (sort === 'rating-high') sortBy = { rating: -1, createdAt: -1 }
    if (sort === 'rating-low') sortBy = { rating: 1, createdAt: -1 }

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.min(50, Math.max(1, Number(limit)))
    const skip = (pageNum - 1) * limitNum

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum)
        .populate('user', 'name'),
      Review.countDocuments(filter),
    ])

    // Rating distribution
    const distribution = await Review.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$rating',
          count: { $sum: 1 },
        },
      },
    ])

    const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    distribution.forEach((d) => { dist[d._id] = d.count })

    return sendSuccessResponseData(res, 'Reviews retrieved', {
      reviews: reviews.map((r) => r.toAPI()),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      distribution: dist,
    })
  } catch (error) {
    console.error('Get reviews error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CREATE REVIEW (authenticated)
|--------------------------------------------------------------------------
| Body: { rating, title, body }
| One review per user per product
*/
const createReview = async (req, res) => {
  try {
    const { productId } = req.params
    const { rating, title, body } = req.body

    if (!rating || !title || !body) {
      return sendBadRequestResponse(res, 'rating, title, and body are required')
    }

    if (rating < 1 || rating > 5) {
      return sendBadRequestResponse(res, 'Rating must be between 1 and 5')
    }

    const product = await Product.findById(productId)
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    // Check for existing review
    const existing = await Review.findOne({
      product: productId,
      user: req.user.userId,
    })

    if (existing) {
      return sendBadRequestResponse(res, 'You have already reviewed this product')
    }

    const verified = await hasPurchased(req.user.userId, productId)

    const review = await Review.create({
      product: productId,
      user: req.user.userId,
      rating,
      title: title.trim(),
      body: body.trim(),
      verified,
    })

    await review.populate('user', 'name')
    await recalcProductRating(productId)

    return sendSuccessResponseData(res, 'Review submitted successfully', {
      review: review.toAPI(),
    })
  } catch (error) {
    console.error('Create review error:', error)
    if (error.code === 11000) {
      return sendBadRequestResponse(res, 'You have already reviewed this product')
    }
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE REVIEW (own)
|--------------------------------------------------------------------------
*/
const updateReview = async (req, res) => {
  try {
    const { id } = req.params
    const { rating, title, body } = req.body

    const review = await Review.findOne({ _id: id, user: req.user.userId })
    if (!review) {
      return sendNotFoundResponse(res, 'Review not found')
    }

    if (rating !== undefined) review.rating = rating
    if (title !== undefined) review.title = title.trim()
    if (body !== undefined) review.body = body.trim()

    await review.save()
    await review.populate('user', 'name')
    await recalcProductRating(review.product)

    return sendSuccessResponseData(res, 'Review updated', {
      review: review.toAPI(),
    })
  } catch (error) {
    console.error('Update review error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| DELETE REVIEW (own)
|--------------------------------------------------------------------------
*/
const deleteReview = async (req, res) => {
  try {
    const { id } = req.params

    const review = await Review.findOne({ _id: id, user: req.user.userId })
    if (!review) {
      return sendNotFoundResponse(res, 'Review not found')
    }

    const productId = review.product
    await review.deleteOne()
    await recalcProductRating(productId)

    return sendSuccessResponseData(res, 'Review deleted', null)
  } catch (error) {
    console.error('Delete review error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| MARK HELPFUL (any authenticated user)
|--------------------------------------------------------------------------
| One mark per user per review
*/
const markHelpful = async (req, res) => {
  try {
    const { id } = req.params

    const review = await Review.findById(id)
    if (!review) {
      return sendNotFoundResponse(res, 'Review not found')
    }

    // Already marked?
    if (review.helpfulBy.some((uid) => uid.toString() === req.user.userId)) {
      return sendBadRequestResponse(res, 'You already marked this helpful')
    }

    review.helpful += 1
    review.helpfulBy.push(req.user.userId)
    await review.save()

    return sendSuccessResponseData(res, 'Marked as helpful', {
      helpful: review.helpful,
    })
  } catch (error) {
    console.error('Mark helpful error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET MY REVIEWS (authenticated)
|--------------------------------------------------------------------------
*/
const getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ user: req.user.userId })
      .sort({ createdAt: -1 })
      .populate('product', 'name image price')
      .populate('user', 'name')

    return sendSuccessResponseData(res, 'My reviews retrieved', {
      reviews: reviews.map((r) => ({
        ...r.toAPI(),
        product: r.product,
      })),
    })
  } catch (error) {
    console.error('Get my reviews error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADMIN: HIDE REVIEW
|--------------------------------------------------------------------------
*/
const hideReview = async (req, res) => {
  try {
    const { id } = req.params
    const { isHidden = true } = req.body

    const review = await Review.findById(id)
    if (!review) {
      return sendNotFoundResponse(res, 'Review not found')
    }

    review.isHidden = !!isHidden
    await review.save()
    await recalcProductRating(review.product)

    return sendSuccessResponseData(res, isHidden ? 'Review hidden' : 'Review restored', {
      review: review.toAPI(),
    })
  } catch (error) {
    console.error('Hide review error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
  markHelpful,
  getMyReviews,
  hideReview,
}