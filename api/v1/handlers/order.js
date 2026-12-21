// app/v1/handlers/order.js
const mongoose = require('mongoose')
const Order = require('../models/order')
const Cart = require('../models/cart')
const Product = require('../models/product')
const User = require('../models/user')
const { debitWallet } = require('./wallet')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GENERATE ORDER NUMBER
|--------------------------------------------------------------------------
*/
const generateOrderNumber = () => {
  const num = Math.floor(100000 + Math.random() * 900000)
  return `EMX-${num}`
}

/*
|--------------------------------------------------------------------------
| CREATE ORDER (from cart)
|--------------------------------------------------------------------------
| Body:
|   - shippingAddress: { firstName, lastName, address, city, state, postalCode, country, phone }
|   - email
|   - paymentMethod:   'wallet' | 'card' | 'transfer' | 'opay' | 'paypal'
|   - couponCode?:     string
|
| If paymentMethod === 'wallet' → atomically debit + mark paid
| Otherwise → order is created 'pending', payment flow happens after
*/
const createOrder = async (req, res) => {
  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    const { shippingAddress, email, paymentMethod, couponCode } = req.body

    if (!shippingAddress || !email || !paymentMethod) {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(
        res,
        'shippingAddress, email, and paymentMethod are required'
      )
    }

    // ─── Load cart ───────────────────────────────────────
    const cart = await Cart.findOne({ user: req.user.userId })
      .populate('items.product')
      .session(session)

    if (!cart || cart.items.length === 0) {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(res, 'Cart is empty')
    }

    // ─── Validate stock + build items ────────────────────
    const orderItems = []
    let subtotal = 0

    for (const it of cart.items) {
      const p = it.product
      if (!p || !p.isActive) {
        await session.abortTransaction()
        session.endSession()
        return sendBadRequestResponse(res, `Product ${p?.name || 'unknown'} is no longer available`)
      }
      if (p.stock < it.quantity) {
        await session.abortTransaction()
        session.endSession()
        return sendBadRequestResponse(res, `Insufficient stock for ${p.name}`)
      }

      orderItems.push({
        product: p._id,
        name: p.name,
        price: p.price,
        quantity: it.quantity,
        image: p.image,
        color: it.color,
        size: it.size,
      })
      subtotal += p.price * it.quantity
    }

    // ─── Totals ──────────────────────────────────────────
    let discount = 0
    const COUPONS = { SAVE10: 10, WELCOME: 15, EMOX20: 20 }
    let coupon = null
    if (couponCode) {
      const code = couponCode.trim().toUpperCase()
      if (COUPONS[code]) {
        discount = Math.round(subtotal * (COUPONS[code] / 100))
        coupon = { code, discountPercent: COUPONS[code] }
      }
    }

    const discountedSubtotal = subtotal - discount
    const shipping = discountedSubtotal >= 50000 ? 0 : 2500
    const tax = Math.round(discountedSubtotal * 0.075)
    const total = discountedSubtotal + shipping + tax

    // ─── Deduct stock ────────────────────────────────────
    for (const it of cart.items) {
      await Product.updateOne(
        { _id: it.product._id },
        { $inc: { stock: -it.quantity } },
        { session }
      )
    }

    // ─── Create order ────────────────────────────────────
    const orderNumber = generateOrderNumber()

    const [order] = await Order.create(
      [
        {
          orderNumber,
          user: req.user.userId,
          items: orderItems,
          subtotal,
          shipping,
          tax,
          discount,
          total,
          shippingAddress,
          email,
          paymentMethod,
          paymentStatus: 'pending',
          status: 'processing',
          coupon,
          statusHistory: [{ status: 'processing', note: 'Order created' }],
        },
      ],
      { session }
    )

    // ─── If paying with wallet → debit now ────────────────
    if (paymentMethod === 'wallet') {
      const txn = await debitWallet({
        userId: req.user.userId,
        amount: total,
        type: 'purchase',
        description: `Order ${orderNumber}`,
        reference: orderNumber,
        session,
      })

      if (!txn) {
        await session.abortTransaction()
        session.endSession()
        return sendBadRequestResponse(res, 'Insufficient wallet balance')
      }

      order.paymentStatus = 'paid'
      order.paymentReference = orderNumber
      order.paidAt = new Date()
      order.statusHistory.push({ status: 'paid', note: 'Wallet payment' })
      await order.save({ session })
    }

    // ─── Clear cart ──────────────────────────────────────
    cart.items = []
    await cart.save({ session })

    await session.commitTransaction()
    session.endSession()

    return sendSuccessResponseData(res, 'Order created successfully', {
      order: order.toAPI(),
      requiresPayment: paymentMethod !== 'wallet',
    })
  } catch (error) {
    await session.abortTransaction()
    session.endSession()
    console.error('Create order error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET MY ORDERS
|--------------------------------------------------------------------------
*/
const getMyOrders = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query

    const filter = { user: req.user.userId }
    if (status && ['processing', 'shipped', 'out-for-delivery', 'delivered', 'cancelled'].includes(status)) {
      filter.status = status
    }

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.min(100, Math.max(1, Number(limit)))
    const skip = (pageNum - 1) * limitNum

    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      Order.countDocuments(filter),
    ])

    return sendSuccessResponseData(res, 'Orders retrieved', {
      orders: orders.map((o) => o.toAPI()),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
    })
  } catch (error) {
    console.error('Get my orders error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET ORDER BY ID
|--------------------------------------------------------------------------
*/
const getOrderById = async (req, res) => {
  try {
    const { id } = req.params
    const order = await Order.findOne({
      $or: [{ _id: id }, { orderNumber: id }],
      user: req.user.userId,
    })

    if (!order) {
      return sendNotFoundResponse(res, 'Order not found')
    }

    return sendSuccessResponseData(res, 'Order retrieved', {
      order: order.toAPI(),
    })
  } catch (error) {
    console.error('Get order error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CANCEL ORDER (customer)
|--------------------------------------------------------------------------
| Only allowed if status is 'processing' and paymentStatus is 'paid'
| Refunds to wallet
*/
const cancelOrder = async (req, res) => {
  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    const { id } = req.params

    const order = await Order.findOne({
      $or: [{ _id: id }, { orderNumber: id }],
      user: req.user.userId,
    }).session(session)

    if (!order) {
      await session.abortTransaction()
      session.endSession()
      return sendNotFoundResponse(res, 'Order not found')
    }

    if (order.status !== 'processing') {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(
        res,
        'Order cannot be cancelled at this stage — it has already shipped'
      )
    }

    if (order.paymentStatus !== 'paid') {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(res, 'Order is not paid — nothing to refund')
    }

    // Refund to wallet
    const { creditWallet } = require('./wallet')
    await creditWallet({
      userId: req.user.userId,
      amount: order.total,
      type: 'refund',
      description: `Refund for order ${order.orderNumber}`,
      reference: `REFUND-${order.orderNumber}`,
      session,
    })

    // Restock products
    for (const it of order.items) {
      await Product.updateOne(
        { _id: it.product },
        { $inc: { stock: it.quantity } },
        { session }
      )
    }

    order.status = 'cancelled'
    order.paymentStatus = 'refunded'
    order.statusHistory.push({ status: 'cancelled', note: 'Cancelled by customer, refunded to wallet' })
    await order.save({ session })

    await session.commitTransaction()
    session.endSession()

    return sendSuccessResponseData(res, 'Order cancelled and refunded to wallet', {
      order: order.toAPI(),
    })
  } catch (error) {
    await session.abortTransaction()
    session.endSession()
    console.error('Cancel order error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADMIN: GET ALL ORDERS
|--------------------------------------------------------------------------
*/
const getAllOrders = async (req, res) => {
  try {
    const { status, paymentStatus, page = 1, limit = 20, search } = req.query

    const filter = {}
    if (status) filter.status = status
    if (paymentStatus) filter.paymentStatus = paymentStatus
    if (search) {
      filter.$or = [
        { orderNumber: new RegExp(search, 'i') },
        { email: new RegExp(search, 'i') },
      ]
    }

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.min(100, Math.max(1, Number(limit)))
    const skip = (pageNum - 1) * limitNum

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate('user', 'name email'),
      Order.countDocuments(filter),
    ])

    return sendSuccessResponseData(res, 'All orders retrieved', {
      orders: orders.map((o) => ({
        ...o.toAPI(),
        user: o.user,
      })),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
    })
  } catch (error) {
    console.error('Get all orders error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADMIN: UPDATE ORDER STATUS
|--------------------------------------------------------------------------
*/
const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params
    const { status, trackingNumber, note } = req.body

    const allowed = ['processing', 'shipped', 'out-for-delivery', 'delivered', 'cancelled']
    if (!allowed.includes(status)) {
      return sendBadRequestResponse(res, 'Invalid status')
    }

    const order = await Order.findOne({ $or: [{ _id: id }, { orderNumber: id }] })
    if (!order) {
      return sendNotFoundResponse(res, 'Order not found')
    }

    order.status = status
    if (trackingNumber) order.trackingNumber = trackingNumber
    order.statusHistory.push({ status, note: note || `Status updated to ${status}` })
    await order.save()

    return sendSuccessResponseData(res, 'Order status updated', {
      order: order.toAPI(),
    })
  } catch (error) {
    console.error('Update order status error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| ADMIN: MARK ORDER PAID (called after payment verify webhook)
|--------------------------------------------------------------------------
*/
const markOrderPaid = async (req, res) => {
  try {
    const { id } = req.params
    const { paymentReference } = req.body

    const order = await Order.findOne({ $or: [{ _id: id }, { orderNumber: id }] })
    if (!order) {
      return sendNotFoundResponse(res, 'Order not found')
    }

    if (order.paymentStatus === 'paid') {
      return sendSuccessResponseData(res, 'Order already paid', {
        order: order.toAPI(),
      })
    }

    order.paymentStatus = 'paid'
    order.paymentReference = paymentReference || order.orderNumber
    order.paidAt = new Date()
    order.statusHistory.push({ status: 'paid', note: 'Payment confirmed' })
    await order.save()

    return sendSuccessResponseData(res, 'Order marked as paid', {
      order: order.toAPI(),
    })
  } catch (error) {
    console.error('Mark order paid error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  createOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
  markOrderPaid,
}