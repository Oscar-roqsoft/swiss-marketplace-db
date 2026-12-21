// app/v1/routes/cart.js
const express = require('express')
const router = express.Router()

const {
  getMyCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
} = require('../handlers/cart')

const { verifyToken } = require('../../../middlewares/authentication')

router.get('/', verifyToken, getMyCart)
router.post('/items', verifyToken, addToCart)
router.patch('/items', verifyToken, updateCartItem)
router.delete('/items', verifyToken, removeFromCart)
router.delete('/', verifyToken, clearCart)

module.exports = router