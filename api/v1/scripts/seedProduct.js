
require('dotenv').config()
const mongoose = require('mongoose')
const Product = require('../models/product')
const Category = require('../models/category')

const seedWatchProduct = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log('MongoDB connected')

    // Find Fashion category
    const category = await Category.findOne({ slug: 'fashion' })

    if (!category) {
      throw new Error('Fashion category not found. Seed the category first.')
    }

    const sku = 'FSH-WAT001'

    // Product details
    const watchImage = 'https://res.cloudinary.com/dpehz96bs/image/upload/v1797831165/watch_otbsvb.jpg'

    const productData = {
      sku,
      name: 'Premium Smart Watch',
      description:
        'A stylish and modern smart watch designed for everyday use. Features fitness tracking, heart rate monitoring, call notifications, and a long-lasting battery.',

      badge: 'New',
      brand: 'TechTime',
      category: category._id,

      price: 55000,
      oldPrice: 70000,
      stock: 35,

      image: watchImage,
      images: [
        watchImage,
        watchImage,
        watchImage,
      ],

      colors: [
        {
          value: 'black',
          label: 'Midnight Black',
          hex: '#171717',
        },
        {
          value: 'silver',
          label: 'Silver',
          hex: '#C0C0C0',
        },
        {
          value: 'gold',
          label: 'Rose Gold',
          hex: '#B76E79',
        },
      ],

      sizes: [
        {
          value: '40mm',
          label: '40mm',
          disabled: false,
        },
        {
          value: '42mm',
          label: '42mm',
          disabled: false,
        },
        {
          value: '44mm',
          label: '44mm',
          disabled: false,
        },
      ],

      isLatest: true,
      isBestSeller: true,
      isDeal: true,
      isActive: true,
    }

    // Check if product already exists
    const existing = await Product.findOne({ sku })

    if (existing) {
      Object.assign(existing, productData)
      await existing.save()

      console.log('Watch product updated successfully')
    } else {
      await Product.create(productData)

      console.log('Watch product created successfully')
    }

  } catch (error) {
    console.error('Error seeding watch product:', error)
  } finally {
    await mongoose.disconnect()
    console.log('MongoDB disconnected')
  }
}

seedWatchProduct()

