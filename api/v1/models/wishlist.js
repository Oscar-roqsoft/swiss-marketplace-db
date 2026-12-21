// app/v1/models/wishlist.js
const mongoose = require('mongoose')

const WishlistSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true,
  },
  products: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
    },
  ],
  updatedAt: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true })

WishlistSchema.methods.toAPI = function () {
  return {
    productIds: this.products.map((p) => p.toString()),
    count: this.products.length,
  }
}

module.exports = mongoose.model('Wishlist', WishlistSchema)