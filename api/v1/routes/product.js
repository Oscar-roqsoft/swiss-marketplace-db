// app/v1/routes/product.js
const express = require('express')
const router = express.Router()

const {
  getAllProducts,
  getProductById,
  getProductBySku,
  getRelatedProducts,
  searchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  updateStock,
} = require('../handlers/product')

const { verifyToken,adminAuth } = require('../../../middlewares/authentication')

// Public
router.get('/', getAllProducts)
router.get('/search', searchProducts)
router.get('/sku/:sku', getProductBySku)
router.get('/:id', getProductById)
router.get('/:id/related', getRelatedProducts)

// Admin
router.post('/', verifyToken, adminAuth, createProduct)
router.put('/:id', verifyToken, adminAuth, updateProduct)
router.delete('/:id', verifyToken, adminAuth, deleteProduct)
router.patch('/:id/stock', verifyToken, adminAuth, updateStock)

module.exports = router