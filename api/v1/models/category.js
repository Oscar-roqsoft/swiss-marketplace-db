// app/v1/models/category.js
const mongoose = require('mongoose')

const CategorySchema = new mongoose.Schema({
  slug: {
    type: String,
    required: [true, 'Slug is required'],
    unique: true,
    lowercase: true,
    trim: true,
  },
  name: {
    type: String,
    required: [true, 'Category name is required'],
    trim: true,
  },
  tagline: {
    type: String,
    trim: true,
    default: '',
  },
  icon: {
    type: String,
    trim: true,
    default: 'package',
  },
  image: {
    type: String,
    default: '',
  },
  order: {
    type: Number,
    default: 0,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

CategorySchema.methods.toAPI = function () {
  return {
    id: this._id.toString(),
    slug: this.slug,
    name: this.name,
    tagline: this.tagline,
    icon: this.icon,
    image: this.image,
    order: this.order,
  }
}

module.exports = mongoose.model('Category', CategorySchema)