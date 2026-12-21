// app/v1/handlers/product.js
const Product = require('../models/product')
const Category = require('../models/category')

require('dotenv').config()
const mongoose = require('mongoose')

const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GET ALL PRODUCTS
|--------------------------------------------------------------------------
| Query params:
|   - category       (slug or ObjectId)
|   - search         (full-text search)
|   - minPrice, maxPrice
|   - minRating
|   - inStock        (true|false)
|   - isLatest, isBestSeller, isDeal
|   - sort           (featured|price-asc|price-desc|rating|newest)
|   - page, limit
*/
const getAllProducts = async (req, res) => {
  try {
    const {
      category,
      search,
      minPrice,
      maxPrice,
      minRating,
      inStock,
      isLatest,
      isBestSeller,
      isDeal,
      sort = 'featured',
      page = 1,
      limit = 12,
    } = req.query

    const filter = { isActive: true }

    // Category filter — accept slug or id
    if (category) {
      if (/^[0-9a-fA-F]{24}$/.test(category)) {
        filter.category = category
      } else {
        const cat = await Category.findOne({ slug: category })
        if (!cat) {
          return sendSuccessResponseData(res, 'No products found', {
            products: [], total: 0, page: 1, pages: 0,
          })
        }
        filter.category = cat._id
      }
    }

    if (minPrice || maxPrice) {
      filter.price = {}
      if (minPrice) filter.price.$gte = Number(minPrice)
      if (maxPrice) filter.price.$lte = Number(maxPrice)
    }

    if (minRating) filter.rating = { $gte: Number(minRating) }

    if (inStock === 'true') filter.stock = { $gt: 0 }
    if (inStock === 'false') filter.stock = 0

    if (isLatest === 'true') filter.isLatest = true
    if (isBestSeller === 'true') filter.isBestSeller = true
    if (isDeal === 'true') filter.isDeal = true

    if (search) filter.$text = { $search: search }

    let sortBy = { createdAt: -1 }
    if (sort === 'price-asc')  sortBy = { price: 1 }
    if (sort === 'price-desc') sortBy = { price: -1 }
    if (sort === 'rating')     sortBy = { rating: -1, reviewsCount: -1 }
    if (sort === 'newest')     sortBy = { createdAt: -1 }
    if (sort === 'featured')   sortBy = { isBestSeller: -1, rating: -1 }

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.min(100, Math.max(1, Number(limit)))
    const skip = (pageNum - 1) * limitNum

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('category', 'slug name')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Product.countDocuments(filter),
    ])

    return sendSuccessResponseData(res, 'Products retrieved successfully', {
      products: products.map((p) => p.toAPI()),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      limit: limitNum,
    })
  } catch (error) {
    console.error('Get all products error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET SINGLE PRODUCT
|--------------------------------------------------------------------------
*/
const getProductById = async (req, res) => {
  try {
    const { id } = req.params
    const product = await Product.findOne({ _id: id, isActive: true })
      .populate('category', 'slug name')

    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    return sendSuccessResponseData(res, 'Product retrieved', {
      product: product.toAPI(),
    })
  } catch (error) {
    console.error('Get product error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET PRODUCT BY SKU
|--------------------------------------------------------------------------
*/
const getProductBySku = async (req, res) => {
  try {
    const { sku } = req.params
    const product = await Product.findOne({
      sku: sku.toUpperCase(),
      isActive: true,
    }).populate('category', 'slug name')

    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    return sendSuccessResponseData(res, 'Product retrieved', {
      product: product.toAPI(),
    })
  } catch (error) {
    console.error('Get product by SKU error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET RELATED PRODUCTS
|--------------------------------------------------------------------------
*/
const getRelatedProducts = async (req, res) => {
  try {
    const { id } = req.params
    const { limit = 4 } = req.query

    const product = await Product.findById(id).select('category')
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    const related = await Product.find({
      _id: { $ne: id },
      category: product.category,
      isActive: true,
    })
      .sort({ rating: -1, reviewsCount: -1 })
      .limit(Math.min(20, Number(limit)))
      .populate('category', 'slug name')

    return sendSuccessResponseData(res, 'Related products retrieved', {
      products: related.map((p) => p.toAPI()),
    })
  } catch (error) {
    console.error('Get related products error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| SEARCH PRODUCTS
|--------------------------------------------------------------------------
*/
const searchProducts = async (req, res) => {
  try {
    const { q, limit = 20 } = req.query

    if (!q || !q.trim()) {
      return sendSuccessResponseData(res, 'No search query', {
        products: [], total: 0,
      })
    }

    const products = await Product.find({
      $text: { $search: q.trim() },
      isActive: true,
    })
      .sort({ score: { $meta: 'textScore' } })
      .limit(Math.min(50, Number(limit)))
      .populate('category', 'slug name')

    return sendSuccessResponseData(res, 'Search results', {
      products: products.map((p) => p.toAPI()),
      total: products.length,
      query: q.trim(),
    })
  } catch (error) {
    console.error('Search products error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CREATE PRODUCT (admin)
|--------------------------------------------------------------------------
*/
const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      badge,
      brand,
      category,
      price,
      oldPrice,
      stock,
      image,
      images,
      colors,
      sizes,
      isLatest,
      isBestSeller,
      isDeal,
    } = req.body

    if (!name || !description || !price || !image || !category) {
      return sendBadRequestResponse(
        res,
        'name, description, price, image, and category are required'
      )
    }

    const cat = await Category.findById(category)
    if (!cat) {
      return sendBadRequestResponse(res, 'Invalid category')
    }

    const product = await Product.create({
      name: name.trim(),
      description: description.trim(),
      badge: badge || '',
      brand: brand || '',
      category,
      price,
      oldPrice: oldPrice || 0,
      stock: stock || 0,
      image,
      images: images || [],
      colors: colors || [],
      sizes: sizes || [],
      isLatest: !!isLatest,
      isBestSeller: !!isBestSeller,
      isDeal: !!isDeal,
      isActive: true,
    })

    await product.populate('category', 'slug name')

    return sendSuccessResponseData(res, 'Product created successfully', {
      product: product.toAPI(),
    })
  } catch (error) {
    console.error('Create product error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE PRODUCT (admin)
|--------------------------------------------------------------------------
*/
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params
    const updates = req.body

    const product = await Product.findById(id)
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    const allowed = [
      'name', 'description', 'badge', 'brand', 'category',
      'price', 'oldPrice', 'stock', 'image', 'images',
      'colors', 'sizes', 'isLatest', 'isBestSeller', 'isDeal', 'isActive',
    ]

    allowed.forEach((field) => {
      if (updates[field] !== undefined) {
        product[field] = updates[field]
      }
    })

    if (updates.category) {
      const cat = await Category.findById(updates.category)
      if (!cat) {
        return sendBadRequestResponse(res, 'Invalid category')
      }
    }

    await product.save()
    await product.populate('category', 'slug name')

    return sendSuccessResponseData(res, 'Product updated successfully', {
      product: product.toAPI(),
    })
  } catch (error) {
    console.error('Update product error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| DELETE PRODUCT (admin — soft delete)
|--------------------------------------------------------------------------
*/
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params

    const product = await Product.findById(id)
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    product.isActive = false
    await product.save()

    return sendSuccessResponseData(res, 'Product deleted successfully', null)
  } catch (error) {
    console.error('Delete product error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE STOCK (admin)
|--------------------------------------------------------------------------
| Pass `delta` (+/-) or `set` (absolute)
*/
const updateStock = async (req, res) => {
  try {
    const { id } = req.params
    const { delta, set } = req.body

    if (delta === undefined && set === undefined) {
      return sendBadRequestResponse(res, 'Provide either delta or set')
    }

    const product = await Product.findById(id)
    if (!product) {
      return sendNotFoundResponse(res, 'Product not found')
    }

    if (set !== undefined) {
      product.stock = Math.max(0, Number(set))
    } else if (delta !== undefined) {
      product.stock = Math.max(0, product.stock + Number(delta))
    }

    await product.save()
    await product.populate('category', 'slug name')

    return sendSuccessResponseData(res, 'Stock updated', {
      product: product.toAPI(),
    })
  } catch (error) {
    console.error('Update stock error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}



module.exports = {
  getAllProducts,
  getProductById,
  getProductBySku,
  getRelatedProducts,
  searchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  updateStock,
}