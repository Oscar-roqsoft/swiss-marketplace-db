// app/v1/routes/auth.js
const express = require('express')
const router = express.Router()

const {
  register,
  verifyOTP,
  resendOTP,
  login,
  refreshToken,
  logout,
  forgotPassword,
  resetPassword,
  updatePassword,
  getCurrentUser,
  getAllUsers,
} = require('../handlers/auth')

const { verifyToken,adminAuth } = require('../../../middlewares/authentication')
// const { adminAuth } = require('../../../middlewares/authorization')

// ─── Public routes ──────────────────────────────────────────
router.post('/register', register)
router.post('/verify-otp', verifyOTP)
router.post('/resend-otp', resendOTP)
router.post('/login', login)
router.post('/refresh-token', refreshToken)
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)

// ─── Authenticated routes ───────────────────────────────────
router.get('/me', verifyToken, getCurrentUser)
router.post('/logout', verifyToken, logout)
router.post('/update-password', verifyToken, updatePassword)

// ─── Admin routes ───────────────────────────────────────────
router.get('/users', verifyToken, adminAuth, getAllUsers)

module.exports = router