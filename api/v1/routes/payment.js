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

// ─── Public webhook routes (no auth) ────────────────────
// Raw body is preserved by the global body-parser config (see below)
router.post('/webhooks/paystack', paystackWebhook)
router.post('/webhooks/flutterwave', flutterwaveWebhook)
router.post('/webhooks/opay', opayWebhook)

// ─── Authenticated ──────────────────────────────────────
router.post('/initialize', verifyToken, initializePayment)
router.get('/verify', verifyToken, verifyPayment)
router.get('/:reference', verifyToken, getPaymentByReference)

module.exports = router