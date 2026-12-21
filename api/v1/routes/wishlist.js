// app/v1/routes/wishlist.js
const express = require('express')
const router = express.Router()

const {
  getMyWishlist,
  toggleWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
} = require('../handlers/wishlist')

const { verifyToken } = require('../../../middlewares/authentication')

router.get('/', verifyToken, getMyWishlist)
router.post('/toggle', verifyToken, toggleWishlist)
router.post('/add', verifyToken, addToWishlist)
router.post('/remove', verifyToken, removeFromWishlist)
router.delete('/clear', verifyToken, clearWishlist)

module.exports = router