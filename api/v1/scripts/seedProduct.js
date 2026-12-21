// scripts/seedSpeakerProduct.js
require('dotenv').config()
const mongoose = require('mongoose')
const Product = require('../models/product')
const Category = require('../models/category')

/**
 * Creates a "Bluetooth Speaker" product inside the Electronics category.
 *
 * Requires the "electronics" category to exist — run seedCategory.js first.
 *
 * Run:  node scripts/seedSpeakerProduct.js
 */
const seedSpeakerProduct = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log('✓ MongoDB connected')

    // Find the electronics category
    const category = await Category.findOne({ slug: 'electronics' })
    if (!category) {
      console.error('✗ Category "electronics" not found — run seedCategory.js first')
      await mongoose.disconnect()
      process.exit(1)
    }
    console.log('✓ Found category:', category._id.toString())

    const sku = 'EMX-SPK001'

    // Check if product already exists
    const existing = await Product.findOne({ sku })

    if (existing) {
      console.log(`Product ${sku} already exists — updating fields`)
      existing.name = 'Bluetooth Speaker'
      existing.description =
        'Portable Bluetooth speaker with 360° sound, waterproof design, and 12-hour playtime. Perfect for home, outdoors, and travel.'
      existing.badge = 'New'
      existing.brand = 'SoundCore'
      existing.category = category._id
      existing.price = 28000
      existing.oldPrice = 35000
      existing.stock = 25
      existing.image = 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg'
      existing.images = [
        'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg',
        'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg',
      ]
      existing.colors = [
        { value: 'black', label: 'Midnight Black', color: '#0F172A' },
        { value: 'blue',  label: 'Ocean Blue',     color: '#1E3A8A' },
      ]
      existing.sizes = []
      existing.isLatest = true
      existing.isBestSeller = false
      existing.isDeal = true
      existing.isActive = true
      await existing.save()
      console.log('✓ Product updated:', existing._id.toString())
    } else {
      const product = await Product.create({
        sku,
        name: 'Bluetooth Speaker',
        description:
          'Portable Bluetooth speaker with 360° sound, waterproof design, and 12-hour playtime. Perfect for home, outdoors, and travel.',
        badge: 'New',
        brand: 'SoundCore',
        category: category._id,
        price: 28000,
        oldPrice: 35000,
        stock: 25,
        image: 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg',
        images: [
          'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg',
          'https://res.cloudinary.com/dpehz96bs/image/upload/v1797792539/speaker_nn5tfi.jpg',
        ],
        colors: [
          { value: 'black', label: 'Midnight Black', color: '#0F172A' },
          { value: 'blue',  label: 'Ocean Blue',     color: '#1E3A8A' },
        ],
        sizes: [],
        isLatest: true,
        isBestSeller: true,
        isDeal: true,
        isActive: true,
      })
      console.log('✓ Product created:', product._id.toString())
      console.log('  → sku:', product.sku)
      console.log('  → name:', product.name)
      console.log('  → price:', product.price)
      console.log('  → category:', category.name)
    }

    await mongoose.disconnect()
    console.log('✓ Done')
    process.exit(0)
  } catch (error) {
    console.error('✗ Seed product error:', error.message)
    await mongoose.disconnect()
    process.exit(1)
  }
}

seedSpeakerProduct()