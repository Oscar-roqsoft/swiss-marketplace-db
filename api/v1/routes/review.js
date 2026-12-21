// app/v1/routes/review.js
const express = require('express')
const router = express.Router()

const {
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
  markHelpful,
  getMyReviews,
  hideReview,
} = require('../handlers/review')

const { verifyToken,adminAuth } = require('../../../middlewares/authentication')

// Public — product reviews list
router.get('/product/:productId', getProductReviews)

// Authenticated — user reviews
router.get('/my', verifyToken, getMyReviews)
router.post('/product/:productId', verifyToken, createReview)
router.put('/:id', verifyToken, updateReview)
router.delete('/:id', verifyToken, deleteReview)
router.post('/:id/helpful', verifyToken, markHelpful)

// Admin
router.patch('/:id/hide', verifyToken, adminAuth, hideReview)

module.exports = router