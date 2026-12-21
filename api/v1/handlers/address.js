// app/v1/handlers/address.js
const Address = require('../models/address')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GET MY ADDRESSES
|--------------------------------------------------------------------------
*/
const getMyAddresses = async (req, res) => {
  try {
    const addresses = await Address.find({ user: req.user.userId }).sort({
      isDefault: -1,
      createdAt: -1,
    })

    return sendSuccessResponseData(res, 'Addresses retrieved', {
      addresses: addresses.map((a) => a.toAPI()),
    })
  } catch (error) {
    console.error('Get addresses error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| CREATE ADDRESS
|--------------------------------------------------------------------------
| Body: { label, firstName, lastName, address, city, state, postalCode, country, phone, isDefault? }
| If isDefault is true → unset other addresses' isDefault
| If it's the first address → auto-default
*/
const createAddress = async (req, res) => {
  try {
    const {
      label = 'Home',
      firstName,
      lastName,
      address,
      city,
      state,
      postalCode,
      country = 'Nigeria',
      phone = '',
      isDefault = false,
    } = req.body

    if (!firstName || !lastName || !address || !city || !state || !postalCode) {
      return sendBadRequestResponse(
        res,
        'firstName, lastName, address, city, state, postalCode are required'
      )
    }

    const existingCount = await Address.countDocuments({ user: req.user.userId })
    const shouldBeDefault = isDefault || existingCount === 0

    // If making default → unset existing defaults
    if (shouldBeDefault) {
      await Address.updateMany(
        { user: req.user.userId },
        { $set: { isDefault: false } }
      )
    }

    const addr = await Address.create({
      user: req.user.userId,
      label,
      firstName,
      lastName,
      address,
      city,
      state,
      postalCode,
      country,
      phone,
      isDefault: shouldBeDefault,
    })

    return sendSuccessResponseData(res, 'Address created', {
      address: addr.toAPI(),
    })
  } catch (error) {
    console.error('Create address error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE ADDRESS
|--------------------------------------------------------------------------
*/
const updateAddress = async (req, res) => {
  try {
    const { id } = req.params
    const updates = req.body

    const addr = await Address.findOne({ _id: id, user: req.user.userId })
    if (!addr) {
      return sendNotFoundResponse(res, 'Address not found')
    }

    const allowed = [
      'label', 'firstName', 'lastName', 'address',
      'city', 'state', 'postalCode', 'country', 'phone',
    ]

    allowed.forEach((field) => {
      if (updates[field] !== undefined) addr[field] = updates[field]
    })

    // If setting default
    if (updates.isDefault === true) {
      await Address.updateMany(
        { user: req.user.userId, _id: { $ne: addr._id } },
        { $set: { isDefault: false } }
      )
      addr.isDefault = true
    }

    await addr.save()

    return sendSuccessResponseData(res, 'Address updated', {
      address: addr.toAPI(),
    })
  } catch (error) {
    console.error('Update address error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| DELETE ADDRESS
|--------------------------------------------------------------------------
| If deleting the default → promote the next one
*/
const deleteAddress = async (req, res) => {
  try {
    const { id } = req.params

    const addr = await Address.findOne({ _id: id, user: req.user.userId })
    if (!addr) {
      return sendNotFoundResponse(res, 'Address not found')
    }

    const wasDefault = addr.isDefault
    await addr.deleteOne()

    if (wasDefault) {
      const next = await Address.findOne({ user: req.user.userId }).sort({ createdAt: -1 })
      if (next) {
        next.isDefault = true
        await next.save()
      }
    }

    return sendSuccessResponseData(res, 'Address deleted', null)
  } catch (error) {
    console.error('Delete address error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| SET AS DEFAULT
|--------------------------------------------------------------------------
*/
const setDefaultAddress = async (req, res) => {
  try {
    const { id } = req.params

    const addr = await Address.findOne({ _id: id, user: req.user.userId })
    if (!addr) {
      return sendNotFoundResponse(res, 'Address not found')
    }

    await Address.updateMany(
      { user: req.user.userId },
      { $set: { isDefault: false } }
    )
    addr.isDefault = true
    await addr.save()

    return sendSuccessResponseData(res, 'Address set as default', {
      address: addr.toAPI(),
    })
  } catch (error) {
    console.error('Set default error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getMyAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
}