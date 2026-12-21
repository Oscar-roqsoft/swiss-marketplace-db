// app/v1/models/user.js
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide name'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters'],
    maxlength: [60, 'Name is too long'],
  },
  email: {
    type: String,
    required: [true, 'Please provide email'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email'],
  },
  password: {
    type: String,
    required: [true, 'Please provide password'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false,
  },
  phone: { type: String, trim: true, default: '' },
  country: { type: String, trim: true, default: 'Nigeria' },
  city: { type: String, trim: true, default: '' },
  address: { type: String, trim: true, default: '' },
  dateOfBirth: { type: Date, default: null },
  gender: {
    type: String,
    enum: ['', 'male', 'female', 'other'],
    default: '',
  },
  bio: { type: String, trim: true, default: '', maxlength: 200 },

  // ─── Referral ────────────────────────────────────────────
  referralCode: {
    type: String,
    unique: true,
    sparse: true,
    uppercase: true,
    trim: true,
  },
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },

  // ─── Wallet (mirrors frontend `wallet` store) ────────────
  // All values stored in base currency (NGN). Frontend converts
  // to GHS/USD based on active currency.
  wallet: {
    balance: { type: Number, default: 0, min: 0 },   // NGN
  },

  // ─── Stats ───────────────────────────────────────────────
  totalDeposits: { type: Number, default: 0 },
  totalSpent: { type: Number, default: 0 },
  totalOrders: { type: Number, default: 0 },

  // ─── Role ────────────────────────────────────────────────
  role: {
    type: String,
    enum: ['customer', 'admin'],
    default: 'customer',
  },

  // ─── Verification ────────────────────────────────────────
  isVerified: { type: Boolean, default: false },
  isBanned: { type: Boolean, default: false },
  avatar: { type: String, default: '' },

  // ─── Security: 2FA ───────────────────────────────────────
  twoFactorVerification: { type: Boolean, default: false },
  twoFactorSecret: { type: String, select: false, default: '' },

  // ─── Password reset ──────────────────────────────────────
  resetPasswordToken: { type: String, select: false },
  resetPasswordExpire: { type: Date, select: false },

  // Add inside UserSchema definition (before the closing `})`):

// ─── Preferences ─────────────────────────────────────────
preferences: {
    language: {
      type: String,
      enum: ['en', 'fr', 'de', 'it'],
      default: 'en',
    },
    currency: {
      type: String,
      enum: ['NGN', 'GHS', 'USD'],
      default: 'NGN',
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
    },
    newsletter: {
      type: Boolean,
      default: true,
    },
    orderUpdates: {
      type: Boolean,
      default: true,
    },
    marketingEmails: {
      type: Boolean,
      default: false,
    },
  },

  // ─── Metadata ────────────────────────────────────────────
  lastLogin: { type: Date, default: Date.now },
  lastLoginIp: String,
  createdAt: { type: Date, default: Date.now },
})

// ─────────────────────────────────────────────────────────────
// PRE-SAVE HOOKS
// ─────────────────────────────────────────────────────────────
UserSchema.pre('save', async function () {
  // Hash password
  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(10)
    this.password = await bcrypt.hash(this.password, salt)
  }

  // Generate referral code if missing
  if (!this.referralCode) {
    const crypto = require('crypto')
    this.referralCode = crypto.randomBytes(4).toString('hex').toUpperCase()
  }
})

// ─────────────────────────────────────────────────────────────
// METHODS
// ─────────────────────────────────────────────────────────────
UserSchema.methods.comparePassword = async function (candidate) {
  return await bcrypt.compare(candidate, this.password)
}

UserSchema.methods.createJWT = function () {
  return jwt.sign(
    { userId: this._id, email: this.email, role: this.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '15m' }
  )
}

UserSchema.methods.createRefreshToken = function () {
  return jwt.sign(
    { userId: this._id },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d' }
  )
}

module.exports = mongoose.model('User', UserSchema)