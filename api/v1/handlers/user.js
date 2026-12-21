// app/v1/handlers/user.js
const User = require('../models/user')
const bcrypt = require('bcryptjs')
const {
  validatePassword,
  validateEmail,
  sanitizeUser,
} = require('../../../utils/authUtils')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GET MY PROFILE
|--------------------------------------------------------------------------
*/
const getMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    const safeUser = sanitizeUser(user)
    return sendSuccessResponseData(res, 'Profile retrieved successfully', {
      user: safeUser,
    })
  } catch (error) {
    console.error('Get my profile error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE PROFILE
|--------------------------------------------------------------------------
| Updates basic profile fields (name, phone, address, etc.)
| Does NOT update email or password — those have dedicated endpoints
*/
const updateProfile = async (req, res) => {
  try {
    const {
      name,
      phone,
      country,
      city,
      address,
      dateOfBirth,
      gender,
      bio,
    } = req.body

    const user = await User.findById(req.user.userId)
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    // Name — validate length if provided
    if (name !== undefined) {
      if (!name || name.trim().length < 2) {
        return sendBadRequestResponse(res, 'Name must be at least 2 characters')
      }
      user.name = name.trim()
    }

    // Phone
    if (phone !== undefined) {
      user.phone = phone.trim()
    }

    // Country
    if (country !== undefined) {
      user.country = country.trim()
    }

    // City
    if (city !== undefined) {
      user.city = city.trim()
    }

    // Address
    if (address !== undefined) {
      user.address = address.trim()
    }

    // Date of birth
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === null || dateOfBirth === '') {
        user.dateOfBirth = null
      } else {
        const d = new Date(dateOfBirth)
        if (isNaN(d.getTime())) {
          return sendBadRequestResponse(res, 'Invalid date of birth')
        }
        user.dateOfBirth = d
      }
    }

    // Gender
    if (gender !== undefined) {
      const allowed = ['', 'male', 'female', 'other']
      if (!allowed.includes(gender)) {
        return sendBadRequestResponse(res, 'Invalid gender value')
      }
      user.gender = gender
    }

    // Bio
    if (bio !== undefined) {
      if (bio.length > 200) {
        return sendBadRequestResponse(res, 'Bio must be 200 characters or less')
      }
      user.bio = bio.trim()
    }

    await user.save()

    const safeUser = sanitizeUser(user)
    return sendSuccessResponseData(res, 'Profile updated successfully', {
      user: safeUser,
    })
  } catch (error) {
    console.error('Update profile error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE EMAIL
|--------------------------------------------------------------------------
| Changing email requires re-verification via OTP
*/
const updateEmail = async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return sendBadRequestResponse(res, 'Email and password required')
    }

    if (!validateEmail(email)) {
      return sendBadRequestResponse(res, 'Please provide a valid email address')
    }

    const normalizedEmail = email.toLowerCase().trim()
    const user = await User.findById(req.user.userId).select('+password')

    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    // Confirm password before changing email
    const isPasswordCorrect = await user.comparePassword(password)
    if (!isPasswordCorrect) {
      return sendBadRequestResponse(res, 'Password is incorrect')
    }

    // Check if email already used
    const existing = await User.findOne({ email: normalizedEmail })
    if (existing && existing._id.toString() !== user._id.toString()) {
      return sendBadRequestResponse(res, 'Email already in use')
    }

    // Update email + require re-verification
    user.email = normalizedEmail
    user.isVerified = false
    await user.save()

    // TODO: send verification OTP to new email
    // await sendOTPEmail(sanitizeUser(user), user.createJWT())

    return sendSuccessResponseData(
      res,
      'Email updated. Please verify your new email address.',
      { user: sanitizeUser(user) }
    )
  } catch (error) {
    console.error('Update email error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE AVATAR
|--------------------------------------------------------------------------
| Accepts an avatar URL (upload happens client-side to S3/Cloudinary)
*/
const updateAvatar = async (req, res) => {
  try {
    const { avatar } = req.body

    if (!avatar || typeof avatar !== 'string') {
      return sendBadRequestResponse(res, 'Avatar URL required')
    }

    const user = await User.findById(req.user.userId)
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    user.avatar = avatar.trim()
    await user.save()

    const safeUser = sanitizeUser(user)
    return sendSuccessResponseData(res, 'Avatar updated successfully', {
      user: safeUser,
    })
  } catch (error) {
    console.error('Update avatar error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| UPDATE PREFERENCES
|--------------------------------------------------------------------------
| Language, currency, theme, notification toggles
*/
const updatePreferences = async (req, res) => {
  try {
    const {
      language,
      currency,
      theme,
      newsletter,
      orderUpdates,
      marketingEmails,
    } = req.body

    const user = await User.findById(req.user.userId)
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    // Ensure preferences object exists
    if (!user.preferences) user.preferences = {}

    // Validate language
    if (language !== undefined) {
      const allowed = ['en', 'fr', 'de', 'it']
      if (!allowed.includes(language)) {
        return sendBadRequestResponse(res, 'Invalid language')
      }
      user.preferences.language = language
    }

    // Validate currency
    if (currency !== undefined) {
      const allowed = ['NGN', 'GHS', 'USD']
      if (!allowed.includes(currency)) {
        return sendBadRequestResponse(res, 'Invalid currency')
      }
      user.preferences.currency = currency
    }

    // Validate theme
    if (theme !== undefined) {
      const allowed = ['light', 'dark', 'system']
      if (!allowed.includes(theme)) {
        return sendBadRequestResponse(res, 'Invalid theme')
      }
      user.preferences.theme = theme
    }

    // Boolean toggles
    if (newsletter !== undefined) user.preferences.newsletter = !!newsletter
    if (orderUpdates !== undefined) user.preferences.orderUpdates = !!orderUpdates
    if (marketingEmails !== undefined) user.preferences.marketingEmails = !!marketingEmails

    await user.save()

    const safeUser = sanitizeUser(user)
    return sendSuccessResponseData(res, 'Preferences updated successfully', {
      user: safeUser,
    })
  } catch (error) {
    console.error('Update preferences error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| DELETE ACCOUNT
|--------------------------------------------------------------------------
| Soft delete — marks account as deleted but keeps order history
*/
const deleteAccount = async (req, res) => {
  try {
    const { password } = req.body

    if (!password) {
      return sendBadRequestResponse(res, 'Password required to confirm deletion')
    }

    const user = await User.findById(req.user.userId).select('+password')
    if (!user) {
      return sendNotFoundResponse(res, 'User not found')
    }

    // Confirm password
    const isPasswordCorrect = await user.comparePassword(password)
    if (!isPasswordCorrect) {
      return sendBadRequestResponse(res, 'Password is incorrect')
    }

    // Soft delete — anonymize the account, keep order records
    user.name = 'Deleted User'
    user.email = `deleted-${user._id}@emox.local`
    user.phone = ''
    user.address = ''
    user.city = ''
    user.avatar = ''
    user.bio = ''
    user.isBanned = true
    user.isVerified = false
    await user.save()

    return sendSuccessResponseData(res, 'Account deleted successfully', null)
  } catch (error) {
    console.error('Delete account error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

module.exports = {
  getMyProfile,
  updateProfile,
  updateEmail,
  updateAvatar,
  updatePreferences,
  deleteAccount,
}