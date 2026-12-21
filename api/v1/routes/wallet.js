// app/v1/routes/wallet.js
const express = require('express')
const router = express.Router()

const {
  getWallet,
  getTransactions,
  withdraw,
} = require('../handlers/wallet')

const { verifyToken } = require('../../../middlewares/authentication')

router.get('/', verifyToken, getWallet)
router.get('/transactions', verifyToken, getTransactions)
router.post('/withdraw', verifyToken, withdraw)

module.exports = router