// app/v1/models/walletTransaction.js
const mongoose = require('mongoose')

const WalletTransactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['deposit', 'withdrawal', 'purchase', 'refund'],
    required: true,
  },
  // Always positive — direction comes from type
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  currency: {
    type: String,
    default: 'NGN',
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed'],
    default: 'completed',
  },
  description: {
    type: String,
    default: '',
  },
  // Payment reference (for deposits), order id (for purchases), etc.
  reference: {
    type: String,
    default: '',
    index: true,
  },
  // Balance after this transaction — useful for audit trail
  balanceAfter: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

WalletTransactionSchema.methods.toAPI = function () {
  return {
    id: this._id.toString(),
    type: this.type,
    amount: this.amount,
    currency: this.currency,
    status: this.status,
    description: this.description,
    reference: this.reference,
    date: this.createdAt,
  }
}

module.exports = mongoose.model('WalletTransaction', WalletTransactionSchema)