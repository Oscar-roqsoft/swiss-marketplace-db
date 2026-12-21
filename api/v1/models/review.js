// app/v1/models/review.js
const mongoose = require('mongoose')

const ReviewSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  body: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500,
  },
  // Set true if user has a completed order containing this product
  verified: {
    type: Boolean,
    default: false,
  },
  helpful: {
    type: Number,
    default: 0,
  },
  // Track who marked helpful to prevent spam (store user ids)
  helpfulBy: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],
  // Optional: admin moderation
  isHidden: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

// One review per user per product
ReviewSchema.index({ product: 1, user: 1 }, { unique: true })

ReviewSchema.methods.toAPI = function () {
  const initials = (this.user?.name || 'A')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return {
    id: this._id.toString(),
    productId: this.product.toString(),
    name: this.user?.name || 'Anonymous',
    initials,
    date: this.createdAt,
    rating: this.rating,
    verified: this.verified,
    title: this.title,
    body: this.body,
    helpful: this.helpful,
  }
}

module.exports = mongoose.model('Review', ReviewSchema)