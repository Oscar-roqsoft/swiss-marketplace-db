// app/v1/handlers/payment.js
const Payment = require('../models/payment')
const User = require('../models/user')
const Order = require('../models/order')
const { getProvider } = require('../services/paymentProviders')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GENERATE REFERENCE
|--------------------------------------------------------------------------
*/
const generateReference = (prefix = 'PAY') => {
  const rand = Math.random().toString(36).substring(2, 10).toUpperCase()
  return `${prefix}-${Date.now()}-${rand}`
}

/*
|--------------------------------------------------------------------------
| INITIALIZE PAYMENT
|--------------------------------------------------------------------------
| Body:
|   - purpose:     'order' | 'wallet'
|   - provider:    'paystack' | 'flutterwave' | 'opay'
|   - amount:      number (NGN) — required for 'wallet', derived for 'order'
|   - orderId:     string — required for 'order'
|   - callbackUrl: string — where to redirect after payment
*/
const initializePayment = async (req, res) => {
  try {
    const { purpose, provider: providerName, amount, orderId, callbackUrl } = req.body

    if (!purpose || !providerName) {
      return sendBadRequestResponse(res, 'purpose and provider are required')
    }

    if (!['order', 'wallet'].includes(purpose)) {
      return sendBadRequestResponse(res, 'purpose must be order or wallet')
    }

    const user = await User.findById(req.user.userId)
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    let finalAmount = amount
    let order = null

    // ─── Order payment ──────────────────────────────────
    if (purpose === 'order') {
      if (!orderId) {
        return sendBadRequestResponse(res, 'orderId is required for order payments')
      }

      order = await Order.findById(orderId)
      if (!order) {
        return sendNotFoundResponse(res, 'Order not found')
      }

      if (order.user.toString() !== user._id.toString()) {
        return sendBadRequestResponse(res, 'This order does not belong to you')
      }

      if (order.paymentStatus === 'paid') {
        return sendBadRequestResponse(res, 'Order is already paid')
      }

      finalAmount = order.total
    }

    // ─── Wallet top-up ──────────────────────────────────
    if (purpose === 'wallet') {
      if (!finalAmount || finalAmount < 100) {
        return sendBadRequestResponse(res, 'Minimum wallet top-up is ₦100')
      }
    }

    const provider = getProvider(providerName)
    const reference = generateReference(purpose === 'wallet' ? 'WLT' : 'ORD')

    // Create payment record first (so we have reference even if provider fails)
    const payment = await Payment.create({
      reference,
      user: user._id,
      purpose,
      order: order ? order._id : null,
      amount: finalAmount,
      currency: 'NGN',
      provider: providerName,
      status: 'pending',
    })

    // Initialize with provider
    try {
      const result = await provider.initialize({
        email: user.email,
        amount: finalAmount,
        reference,
        callbackUrl: callbackUrl || `${process.env.CLIENT_URL}/payment/callback`,
        metadata: {
          paymentId: payment._id.toString(),
          purpose,
          orderId: order ? order._id.toString() : undefined,
          userId: user._id.toString(),
        },
        customer: {
          id: user._id.toString(),
          name: user.name,
          phone: user.phone,
        },
      })

      payment.providerReference = result.providerReference || ''
      payment.providerResponse = result.raw
      await payment.save()

      return sendSuccessResponseData(res, 'Payment initialized', {
        payment: {
          reference: payment.reference,
          amount: payment.amount,
          provider: payment.provider,
          authorizationUrl: result.authorizationUrl,
        },
      })
    } catch (providerError) {
      payment.status = 'failed'
      payment.providerResponse = { error: providerError.message }
      await payment.save()

      return sendBadRequestResponse(
        res,
        `Payment provider error: ${providerError.message}`
      )
    }
  } catch (error) {
    console.error('Initialize payment error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| VERIFY PAYMENT
|--------------------------------------------------------------------------
| Query: reference
| This is the SOURCE OF TRUTH — always call after redirect / webhook
*/
const verifyPayment = async (req, res) => {
  try {
    const { reference } = req.query

    if (!reference) {
      return sendBadRequestResponse(res, 'reference is required')
    }

    const payment = await Payment.findOne({ reference })
    if (!payment) {
      return sendNotFoundResponse(res, 'Payment not found')
    }

    // Already verified?
    if (payment.status === 'success') {
      return sendSuccessResponseData(res, 'Payment already verified', {
        payment: {
          reference: payment.reference,
          status: payment.status,
          amount: payment.amount,
          purpose: payment.purpose,
        },
      })
    }

    const provider = getProvider(payment.provider)

    try {
      const result = await provider.verify(reference)

      // Map provider status to our status
      let newStatus = 'pending'
      if (result.status === 'success' || result.status === 'successful' || result.status === 'SUCCESS') {
        newStatus = 'success'
      } else if (result.status === 'failed' || result.status === 'FAIL' || result.status === 'abandoned') {
        newStatus = 'failed'
      } else if (result.status === 'CLOSE') {
        newStatus = 'cancelled'
      }

      // Amount sanity check — never credit more than expected
      if (newStatus === 'success' && result.amount < payment.amount) {
        console.warn(`Amount mismatch: expected ${payment.amount}, got ${result.amount}`)
        newStatus = 'failed'
      }

      payment.status = newStatus
      payment.providerReference = result.providerReference || payment.providerReference
      payment.providerResponse = result.raw
      if (newStatus === 'success') payment.paidAt = new Date()
      await payment.save()

      // Fulfill on success (idempotent — checks payment status first)
      if (newStatus === 'success') {
        await fulfillPayment(payment)
      }

      return sendSuccessResponseData(res, 'Payment verified', {
        payment: {
          reference: payment.reference,
          status: payment.status,
          amount: payment.amount,
          purpose: payment.purpose,
        },
      })
    } catch (providerError) {
      return sendBadRequestResponse(
        res,
        `Verification failed: ${providerError.message}`
      )
    }
  }catch (error) {
    console.error('Verify payment error:', error)
  
    return sendInternalServerErrorResponse(
        res,
        'An unexpected error occurred while verifying payment'
      )
  }
}

/*
|--------------------------------------------------------------------------
| FULFILL PAYMENT (internal)
|--------------------------------------------------------------------------
| Idempotent — only fulfills if status is 'success' AND not yet fulfilled
| Called from verify + webhook
*/
const fulfillPayment = async (payment) => {
    if (payment.status !== 'success') return
  
    // Order payment
    if (payment.purpose === 'order' && payment.order) {
      const order = await Order.findById(payment.order)
      if (!order || order.paymentStatus === 'paid') return
  
      order.paymentStatus = 'paid'
      order.paymentReference = payment.reference
      order.paidAt = new Date()
      order.statusHistory.push({ status: 'paid', note: 'Payment confirmed' })
      await order.save()
      return
    }
  
    // Wallet top-up
    if (payment.purpose === 'wallet') {
      const { creditWallet } = require('./wallet')
      await creditWallet({
        userId: payment.user,
        amount: payment.amount,
        type: 'deposit',
        description: `Wallet top-up via ${payment.provider}`,
        reference: payment.reference,
      })
    }
  }

/*
|--------------------------------------------------------------------------
| WEBHOOK — PAYSTACK
|--------------------------------------------------------------------------
| POST /api/v1/payments/webhooks/paystack
| Signature: x-paystack-signature (HMAC-SHA512)
*/
const paystackWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-paystack-signature']
    const rawBody = req.rawBody || JSON.stringify(req.body)

    const provider = getProvider('paystack')
    if (!provider.verifyWebhook(rawBody, signature)) {
      return res.status(401).send('Invalid signature')
    }

    const event = req.body

    // Only process successful charges
    if (event.event !== 'charge.success') {
      return res.sendStatus(200)
    }

    const reference = event.data.reference
    const payment = await Payment.findOne({ reference })
    if (!payment) {
      return res.sendStatus(200) // unknown reference — ignore
    }

    // Idempotency — skip if already processed
    if (payment.webhookReceived) {
      return res.sendStatus(200)
    }

    payment.webhookReceived = true
    payment.webhookProcessedAt = new Date()
    payment.providerReference = event.data.id?.toString() || payment.providerReference
    payment.providerResponse = event
    await payment.save()

    // Verify independently (webhook is a hint, not truth)
    // Then fulfill
    const verifyResult = await provider.verify(reference)
    if (verifyResult.status === 'success' && verifyResult.amount >= payment.amount) {
      payment.status = 'success'
      payment.paidAt = new Date()
      await payment.save()
      await fulfillPayment(payment)
    }

    return res.sendStatus(200)
  } catch (error) {
    console.error('Paystack webhook error:', error)
    // Always return 200 to prevent retries (we'll reconcile via verify)
    return res.sendStatus(200)
  }
}

/*
|--------------------------------------------------------------------------
| WEBHOOK — FLUTTERWAVE
|--------------------------------------------------------------------------
| POST /api/v1/payments/webhooks/flutterwave
| Signature: verif-hash header (secret hash)
*/
const flutterwaveWebhook = async (req, res) => {
  try {
    const signature = req.headers['verif-hash']
    const provider = getProvider('flutterwave')

    if (!provider.verifyWebhook('', signature)) {
      return res.status(401).send('Invalid signature')
    }

    const event = req.body

    // Only process successful charges
    if (event.event !== 'charge.completed' || event.data.status !== 'successful') {
      return res.sendStatus(200)
    }

    const reference = event.data.tx_ref
    const payment = await Payment.findOne({ reference })
    if (!payment) {
      return res.sendStatus(200)
    }

    // Idempotency
    if (payment.webhookReceived) {
      return res.sendStatus(200)
    }

    payment.webhookReceived = true
    payment.webhookProcessedAt = new Date()
    payment.providerReference = event.data.id?.toString() || payment.providerReference
    payment.providerResponse = event
    await payment.save()

    // Verify independently
    const verifyResult = await provider.verify(reference)
    if (verifyResult.status === 'successful' && verifyResult.amount >= payment.amount) {
      payment.status = 'success'
      payment.paidAt = new Date()
      await payment.save()
      await fulfillPayment(payment)
    }

    return res.sendStatus(200)
  } catch (error) {
    console.error('Flutterwave webhook error:', error)
    return res.sendStatus(200)
  }
}

/*
|--------------------------------------------------------------------------
| WEBHOOK — OPAY
|--------------------------------------------------------------------------
| POST /api/v1/payments/webhooks/opay
| Signature: sign header (HMAC-SHA512)
*/
const opayWebhook = async (req, res) => {
  try {
    const signature = req.headers['sign']
    const rawBody = req.rawBody || JSON.stringify(req.body)
    const provider = getProvider('opay')

    if (!provider.verifyWebhook(rawBody, signature)) {
      return res.status(401).send('Invalid signature')
    }

    const event = req.body

    // OPay sends status in payload
    if (event.status !== 'SUCCESS') {
      return res.sendStatus(200)
    }

    const reference = event.reference
    const payment = await Payment.findOne({ reference })
    if (!payment) {
      return res.sendStatus(200)
    }

    // Idempotency
    if (payment.webhookReceived) {
      return res.sendStatus(200)
    }

    payment.webhookReceived = true
    payment.webhookProcessedAt = new Date()
    payment.providerResponse = event
    await payment.save()

    // Verify independently
    const verifyResult = await provider.verify(reference)
    if (verifyResult.status === 'SUCCESS' && verifyResult.amount >= payment.amount) {
      payment.status = 'success'
      payment.paidAt = new Date()
      await payment.save()
      await fulfillPayment(payment)
    }

    return res.sendStatus(200)
  } catch (error) {
    console.error('OPay webhook error:', error)
    return res.sendStatus(200)
  }
}

/*
|--------------------------------------------------------------------------
| GET PAYMENT BY REFERENCE
|--------------------------------------------------------------------------
*/
const getPaymentByReference = async (req, res) => {
  try {
    const { reference } = req.params
    const payment = await Payment.findOne({ reference })
      .populate('order', 'id status total')
      .populate('user', 'name email')

    if (!payment) {
      return sendNotFoundResponse(res, 'Payment not found')
    }

    return sendSuccessResponseData(res, 'Payment retrieved', {
      payment: {
        reference: payment.reference,
        purpose: payment.purpose,
        status: payment.status,
        amount: payment.amount,
        provider: payment.provider,
        order: payment.order,
        paidAt: payment.paidAt,
        createdAt: payment.createdAt,
      },
    })
  } catch (error) {
    console.error('Get payment error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  initializePayment,
  verifyPayment,
  paystackWebhook,
  flutterwaveWebhook,
  opayWebhook,
  getPaymentByReference,
}