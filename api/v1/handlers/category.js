// app/v1/handlers/category.js
const Category = require('../models/category')
const Product = require('../models/product')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GET ALL CATEGORIES
|--------------------------------------------------------------------------
| Includes live product count per category
*/
const getAllCategories = async (req, res) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ order: 1 })

    // Aggregate product counts per category
    const counts = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ])
    const countMap = counts.reduce((acc, c) => {
      acc[c._id.toString()] = c.count
      return acc
    }, {})

    const result = categories.map((c) => ({
      ...c.toAPI(),
      count: countMap[c._id.toString()] || 0,
    }))

    return sendSuccessResponseData(res, 'Categories retrieved', {
      categories: result,
    })
  } catch (error) {
    console.error('Get categories error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET CATEGORY BY SLUG
|--------------------------------------------------------------------------
*/
const getCategoryBySlug = async (req, res) => {
  try {
    const { slug } = req.params
    const category = await Category.findOne({ slug, isActive: true })

    if (!category) {
      return sendNotFoundResponse(res, 'Category not found')
    }

    const count = await Product.countDocuments({
      category: category._id,
      isActive: true,
    })

    return sendSuccessResponseData(res, 'Category retrieved', {
      category: {
        ...category.toAPI(),
        count,
      },
    })
  } catch (error) {
    console.error('Get category error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CREATE CATEGORY (admin)
|--------------------------------------------------------------------------
*/
const createCategory = async (req, res) => {
  try {
    const { slug, name, tagline, icon, image, order } = req.body

    if (!slug || !name) {
      return sendBadRequestResponse(res, 'slug and name are required')
    }

    const existing = await Category.findOne({ slug })
    if (existing) {
      return sendBadRequestResponse(res, 'Category slug already exists')
    }

    const category = await Category.create({
      slug: slug.toLowerCase().trim(),
      name: name.trim(),
      tagline: tagline || '',
      icon: icon || 'package',
      image: image || '',
      order: order || 0,
    })

    return sendSuccessResponseData(res, 'Category created', {
      category: category.toAPI(),
    })
  } catch (error) {
    console.error('Create category error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE CATEGORY (admin)
|--------------------------------------------------------------------------
*/
const updateCategory = async (req, res) => {
  try {
    const { slug } = req.params
    const updates = req.body

    const category = await Category.findOne({ slug })
    if (!category) {
      return sendNotFoundResponse(res, 'Category not found')
    }

    const allowed = ['name', 'tagline', 'icon', 'image', 'order', 'isActive']
    allowed.forEach((field) => {
      if (updates[field] !== undefined) {
        category[field] = updates[field]
      }
    })

    await category.save()

    return sendSuccessResponseData(res, 'Category updated', {
      category: category.toAPI(),
    })
  } catch (error) {
    console.error('Update category error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| DELETE CATEGORY (admin — only if empty)
|--------------------------------------------------------------------------
*/
const deleteCategory = async (req, res) => {
  try {
    const { slug } = req.params

    const category = await Category.findOne({ slug })
    if (!category) {
      return sendNotFoundResponse(res, 'Category not found')
    }

    const productCount = await Product.countDocuments({ category: category._id })
    if (productCount > 0) {
      return sendBadRequestResponse(
        res,
        `Cannot delete: ${productCount} products still use this category`
      )
    }

    await category.deleteOne()

    return sendSuccessResponseData(res, 'Category deleted', null)
  } catch (error) {
    console.error('Delete category error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getAllCategories,
  getCategoryBySlug,
  createCategory,
  updateCategory,
  deleteCategory,
}