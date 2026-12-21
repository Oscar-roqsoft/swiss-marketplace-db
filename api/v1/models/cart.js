// app/v1/models/cart.js
const mongoose = require('mongoose')

const CartItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 1,
    default: 1,
  },
  color: { type: String, default: null },
  size: { type: String, default: null },
  // Snapshot of price at time of add — for price-change awareness
  priceAtAdd: { type: Number, required: true },
}, { _id: false })

const CartSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,   // one cart per user
    index: true,
  },
  items: [CartItemSchema],
  updatedAt: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true })

CartSchema.methods.toAPI = function () {
  const items = this.items.map((it) => {
    const p = it.product
    return {
      id: p._id.toString(),
      name: p.name,
      price: p.price,             // current price (not priceAtAdd)
      image: p.image,
      quantity: it.quantity,
      color: it.color,
      size: it.size,
      stock: p.stock,
      // Flag if price changed since add
      priceChanged: p.price !== it.priceAtAdd,
    }
  })

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0)
  const count = items.reduce((s, i) => s + i.quantity, 0)

  return {
    items,
    count,
    subtotal,
  }
}

module.exports = mongoose.model('Cart', CartSchema)