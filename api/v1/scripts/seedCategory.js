// scripts/seedCategory.js
require('dotenv').config()
const mongoose = require('mongoose')
const Category = require('../app/v1/models/category')

/**
 * Creates (or updates) the "Electronics" category.
 *
 * Run:  node scripts/seedCategory.js
 */
const seedElectronicsCategory = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log('✓ MongoDB connected')

    const slug = 'electronics'

    // Check if already exists
    const existing = await Category.findOne({ slug })

    if (existing) {
      console.log(`Category "${slug}" already exists — updating fields`)
      existing.name = 'Electronics'
      existing.tagline = 'Tech, audio, and gadgets'
      existing.icon = 'laptop'
      existing.image = '/electronics.png'
      existing.order = 1
      existing.isActive = true
      await existing.save()
      console.log('✓ Category updated:', existing._id.toString())
    } else {
      const category = await Category.create({
        slug,
        name: 'Electronics',
        tagline: 'Tech, audio, and gadgets',
        icon: 'laptop',
        image: 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792511/electronics_lrdy2h.png',
        order: 1,
        isActive: true,
      })
      console.log('✓ Category created:', category._id.toString())
      console.log('  → slug:', category.slug)
      console.log('  → name:', category.name)
    }

    await mongoose.disconnect()
    console.log('✓ Done')
    process.exit(0)
  } catch (error) {
    console.error('✗ Seed category error:', error.message)
    await mongoose.disconnect()
    process.exit(1)
  }
}

seedElectronicsCategory()