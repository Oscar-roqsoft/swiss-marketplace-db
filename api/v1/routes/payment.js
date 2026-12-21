
// app/v1/routes/payment.js

const express = require('express')
const router = express.Router()

const {
  initializePayment,
  verifyPayment,
  paystackWebhook,
  flutterwaveWebhook,
  opayWebhook,
  getPaymentByReference,
} = require('../handlers/payment')

const { verifyToken } = require('../../../middlewares/authentication')

// Public webhooks (provider signature verification is required)
router.post('/webhooks/paystack', paystackWebhook)
router.post('/webhooks/flutterwave', flutterwaveWebhook)
router.post('/webhooks/opay', opayWebhook)

// Authenticated routes
router.post('/initialize', verifyToken, initializePayment)

// Public verification using payment reference
router.get('/verify', verifyPayment)

// Authenticated payment history/details
router.get('/:reference', verifyToken, getPaymentByReference)

module.exports = router
