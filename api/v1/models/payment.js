// app/v1/models/payment.js
const mongoose = require('mongoose')

const PaymentSchema = new mongoose.Schema({
  // ─── Identity ────────────────────────────────────────────
  reference: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },

  // ─── Owner ───────────────────────────────────────────────
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },

  // ─── Purpose ─────────────────────────────────────────────
  // 'order'  = paying for a specific order
  // 'wallet' = topping up wallet balance
  purpose: {
    type: String,
    enum: ['order', 'wallet'],
    required: true,
  },

  // Linked order (if purpose === 'order')
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    default: null,
  },

  // ─── Amount (always in NGN) ──────────────────────────────
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  currency: {
    type: String,
    default: 'NGN',
  },

  // ─── Provider ────────────────────────────────────────────
  provider: {
    type: String,
    enum: ['paystack', 'flutterwave', 'opay'],
    required: true,
  },
  providerReference: {
    type: String,   // provider's own transaction id
    default: '',
  },

  // ─── Status ──────────────────────────────────────────────
  // pending → initialized, awaiting payment
  // success → verified paid
  // failed  → failed / abandoned
  // cancelled → user cancelled
  status: {
    type: String,
    enum: ['pending', 'success', 'failed', 'cancelled'],
    default: 'pending',
    index: true,
  },

  // ─── Raw provider response (for audit) ───────────────────
  providerResponse: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },

  // ─── Webhook tracking (idempotency) ──────────────────────
  webhookReceived: {
    type: Boolean,
    default: false,
  },
  webhookProcessedAt: {
    type: Date,
    default: null,
  },

  // ─── Metadata ────────────────────────────────────────────
  paidAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
})

PaymentSchema.pre('save', function (next) {
  this.updatedAt = new Date()
  next()
})

module.exports = mongoose.model('Payment', PaymentSchema)