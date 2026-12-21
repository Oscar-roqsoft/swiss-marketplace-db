// app/v1/routes/order.js
const express = require('express')
const router = express.Router()

const {
  createOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
  markOrderPaid,
} = require('../handlers/order')

const { verifyToken, adminAuth } = require('../../../middlewares/authentication')

// Customer
router.post('/', verifyToken, createOrder)
router.get('/', verifyToken, getMyOrders)
router.get('/:id', verifyToken, getOrderById)
router.post('/:id/cancel', verifyToken, cancelOrder)

// Admin
router.get('/admin/all', verifyToken, adminAuth, getAllOrders)
router.patch('/:id/status', verifyToken, adminAuth, updateOrderStatus)
router.patch('/:id/paid', verifyToken, adminAuth, markOrderPaid)

module.exports = router