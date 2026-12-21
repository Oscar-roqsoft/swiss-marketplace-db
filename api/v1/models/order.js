// app/v1/models/order.js
const mongoose = require('mongoose')

const OrderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  name: String,
  price: Number,
  quantity: Number,
  image: String,
  color: String,
  size: String,
}, { _id: false })

const AddressSchema = new mongoose.Schema({
  firstName: String,
  lastName: String,
  address: String,
  city: String,
  state: String,
  postalCode: String,
  country: String,
  phone: String,
}, { _id: false })

const OrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },

  items: [OrderItemSchema],

  // ─── Totals (all in NGN) ─────────────────────────────────
  subtotal: { type: Number, required: true },
  shipping: { type: Number, default: 0 },
  tax:      { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  total:    { type: Number, required: true },

  // ─── Addresses ───────────────────────────────────────────
  shippingAddress: AddressSchema,
  email: { type: String, required: true },

  // ─── Payment ─────────────────────────────────────────────
  paymentMethod: {
    type: String,
    enum: ['card', 'transfer', 'opay', 'paypal', 'wallet'],
    required: true,
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'pending',
    index: true,
  },
  paymentReference: {
    type: String,
    default: '',
  },
  paidAt: { type: Date, default: null },

  // ─── Order status (lifecycle) ────────────────────────────
  status: {
    type: String,
    enum: ['processing', 'shipped', 'out-for-delivery', 'delivered', 'cancelled'],
    default: 'processing',
    index: true,
  },

  // ─── Tracking ────────────────────────────────────────────
  trackingNumber: { type: String, default: '' },

  // ─── Audit trail ─────────────────────────────────────────
  statusHistory: [
    {
      status: String,
      at: { type: Date, default: Date.now },
      note: String,
    },
  ],

  // ─── Coupon ──────────────────────────────────────────────
  coupon: {
    code: String,
    discountPercent: Number,
  },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
})

OrderSchema.pre('save', function (next) {
  this.updatedAt = new Date()
//   next()
})

OrderSchema.methods.toAPI = function () {
  return {
    id: this._id.toString(),
    orderNumber: this.orderNumber,
    date: this.createdAt,
    status: this.status,
    paymentStatus: this.paymentStatus,
    paymentMethod: this.paymentMethod,
    items: this.items.map((i) => ({
      id: i.product.toString(),
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      image: i.image,
      color: i.color,
      size: i.size,
    })),
    subtotal: this.subtotal,
    shipping: this.shipping,
    tax: this.tax,
    discount: this.discount,
    total: this.total,
    address: this.shippingAddress,
    email: this.email,
    trackingNumber: this.trackingNumber,
    paidAt: this.paidAt,
    statusHistory: this.statusHistory,
  }
}

module.exports = mongoose.model('Order', OrderSchema)