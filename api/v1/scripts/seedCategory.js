
// scripts/seedFashionCategory.js

require('dotenv').config()
const mongoose = require('mongoose')
const Category = require('../models/category')

/**
 * Creates (or updates) the "Fashion" category.
 *
 * Run: node scripts/seedFashionCategory.js
 */

const seedFashionCategory = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log('✓ MongoDB connected')

    const slug = 'fashion'

    // Check if category already exists
    const existing = await Category.findOne({ slug })

    if (existing) {
      console.log(`Category "${slug}" already exists — updating fields`)

      existing.name = 'Fashion'
      existing.tagline = 'Clothing, shoes, bags, and accessories'
      existing.icon = 'shirt'
      existing.image = 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797830637/fashion_v1mebh.png' // Replace with your image path
      existing.order = 2
      existing.isActive = true

      await existing.save()

      console.log('✓ Fashion category updated:', existing._id.toString())

    } else {
      const category = await Category.create({
        slug: 'fashion',
        name: 'Fashion',
        tagline: 'Clothing, shoes, bags, and accessories',
        icon: 'shirt',
        image: 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797830637/fashion_v1mebh.png', // Replace with your image path
        order: 2,
        isActive: true,
      })

      console.log('✓ Fashion category created:', category._id.toString())
      console.log('  → slug:', category.slug)
      console.log('  → name:', category.name)
      console.log('  → image:', category.image)
    }

    await mongoose.disconnect()
    console.log('✓ Done')

    process.exit(0)

  } catch (error) {
    console.error('✗ Seed fashion category error:', error.message)

    await mongoose.disconnect()
    process.exit(1)
  }
}

seedFashionCategory()
