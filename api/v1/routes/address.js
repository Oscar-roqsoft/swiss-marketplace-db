// app/v1/routes/address.js
const express = require('express')
const router = express.Router()

const {
  getMyAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} = require('../handlers/address')

const { verifyToken } = require('../../../middlewares/authentication')

router.get('/', verifyToken, getMyAddresses)
router.post('/', verifyToken, createAddress)
router.put('/:id', verifyToken, updateAddress)
router.delete('/:id', verifyToken, deleteAddress)
router.post('/:id/default', verifyToken, setDefaultAddress)

module.exports = router