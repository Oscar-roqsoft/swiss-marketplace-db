// app/v1/routes/user.js
const express = require('express')
const router = express.Router()

const {
  getMyProfile,
  updateProfile,
  updateEmail,
  updateAvatar,
  updatePreferences,
  deleteAccount,
} = require('../handlers/user')

const { verifyToken } = require('../../../middlewares/authentication')

// ─── Profile ─────────────────────────────────────────────
router.get('/profile', verifyToken, getMyProfile)
router.put('/profile', verifyToken, updateProfile)
router.put('/avatar', verifyToken, updateAvatar)
router.put('/email', verifyToken, updateEmail)

// ─── Preferences ─────────────────────────────────────────
router.put('/preferences', verifyToken, updatePreferences)

// ─── Danger zone ─────────────────────────────────────────
router.delete('/account', verifyToken, deleteAccount)

module.exports = router