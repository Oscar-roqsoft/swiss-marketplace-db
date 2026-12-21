// app/v1/models/product.js
const mongoose = require('mongoose')

const ProductSchema = new mongoose.Schema({
  // ─── Identity ────────────────────────────────────────────
  sku: {
    type: String,
    unique: true,
    sparse: true,
    uppercase: true,
    trim: true,
  },

  // ─── Core fields ─────────────────────────────────────────
  name: {
    type: String,
    required: [true, 'Product name is required'],
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Product description is required'],
    trim: true,
  },
  badge: {
    type: String,
    trim: true,
    default: '',
  },
  brand: {
    type: String,
    trim: true,
    default: '',
  },

  // ─── Category ────────────────────────────────────────────
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true,
    index: true,
  },

  // ─── Pricing (always in base currency = NGN) ─────────────
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  oldPrice: {
    type: Number,
    min: 0,
    default: 0,
  },

  // ─── Stock ───────────────────────────────────────────────
  stock: {
    type: Number,
    default: 0,
    min: 0,
  },

  // ─── Images ──────────────────────────────────────────────
  image: { type: String, required: true },   // main image
  images: [{ type: String }],                // gallery

  // ─── Variants (optional) ─────────────────────────────────
  colors: [
    {
      value: String,   // 'black'
      label: String,   // 'Midnight Black'
      color: String,   // '#0F172A'
    },
  ],
  sizes: [
    {
      value: String,   // 'M'
      label: String,   // 'Medium'
      disabled: { type: Boolean, default: false },
    },
  ],

  // ─── Flags ───────────────────────────────────────────────
  isLatest:        { type: Boolean, default: false, index: true },
  isBestSeller: { type: Boolean, default: false, index: true },
  isDeal:       { type: Boolean, default: false, index: true },
  isActive:     { type: Boolean, default: true,  index: true },

  // ─── Reviews aggregation ─────────────────────────────────
  rating:       { type: Number, default: 0, min: 0, max: 5 },
  reviewsCount: { type: Number, default: 0 },

  // ─── Metadata ────────────────────────────────────────────
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
})

// ─────────────────────────────────────────────────────────────
// INDEXES
// ─────────────────────────────────────────────────────────────
ProductSchema.index({ name: 'text', brand: 'text' })
ProductSchema.index({ category: 1, isActive: 1 })
ProductSchema.index({ price: 1 })
ProductSchema.index({ rating: -1 })
ProductSchema.index({ createdAt: -1 })

// ─────────────────────────────────────────────────────────────
// HOOKS
// ─────────────────────────────────────────────────────────────
ProductSchema.pre('save', function (next) {
  this.updatedAt = new Date()
  if (!this.sku) {
    const rand = Math.random().toString(36).substring(2, 8).toUpperCase()
    this.sku = `EMX-${rand}`
  }
})

// ─────────────────────────────────────────────────────────────
// METHODS
// ─────────────────────────────────────────────────────────────
ProductSchema.methods.toAPI = function () {
  const cat = this.category

  return {
    id: this._id.toString(),
    sku: this.sku,
    name: this.name,
    description: this.description,
    badge: this.badge,
    brand: this.brand,
    category: cat && cat.slug ? {
      id: cat._id.toString(),
      slug: cat.slug,
      name: cat.name,
    } : (cat ? cat.toString() : null),
    price: this.price,
    oldPrice: this.oldPrice,
    stock: this.stock,
    image: this.image,
    images: this.images || [],
    colors: this.colors || [],
    sizes: this.sizes || [],
    isLatest: this.isLatest,
    isBestSeller: this.isBestSeller,
    isDeal: this.isDeal,
    rating: this.rating,
    reviews: this.reviewsCount,
    createdAt: this.createdAt,
  }
}

module.exports = mongoose.model('Product', ProductSchema)