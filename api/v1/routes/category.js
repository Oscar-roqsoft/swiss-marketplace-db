// app/v1/routes/category.js
const express = require('express')
const router = express.Router()

const {
  getAllCategories,
  getCategoryBySlug,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../handlers/category')

const { verifyToken , adminAuth} = require('../../../middlewares/authentication')

// Public
router.get('/', getAllCategories)
router.get('/:slug', getCategoryBySlug)

// Admin
router.post('/', verifyToken, adminAuth, createCategory)
router.put('/:slug', verifyToken, adminAuth, updateCategory)
router.delete('/:slug', verifyToken, adminAuth, deleteCategory)

module.exports = router