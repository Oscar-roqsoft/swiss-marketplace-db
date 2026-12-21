// app/v1/handlers/wallet.js
const mongoose = require('mongoose')
const User = require('../models/user')
const WalletTransaction = require('../models/walletTransaction')
const {
  sendBadRequestResponse,
  sendNotFoundResponse,
  sendUnauthenticatedErrorResponse,
  sendSuccessResponseData,
} = require('../responses')

/*
|--------------------------------------------------------------------------
| GET WALLET — balance + recent transactions
|--------------------------------------------------------------------------
*/
const getWallet = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
    if (!user) return sendNotFoundResponse(res, 'User not found')

    const transactions = await WalletTransaction.find({ user: user._id })
      .sort({ createdAt: -1 })
      .limit(50)

    const totalDeposits = await WalletTransaction.aggregate([
      { $match: { user: user._id, type: 'deposit', status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ])

    const totalSpent = await WalletTransaction.aggregate([
      { $match: { user: user._id, type: 'purchase', status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ])

    return sendSuccessResponseData(res, 'Wallet retrieved', {
      wallet: {
        balance: user.wallet.balance,
        totalDeposits: totalDeposits[0]?.total || 0,
        totalSpent: totalSpent[0]?.total || 0,
        transactions: transactions.map((t) => t.toAPI()),
      },
    })
  } catch (error) {
    console.error('Get wallet error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| GET TRANSACTIONS — with optional filter + pagination
|--------------------------------------------------------------------------
*/
const getTransactions = async (req, res) => {
  try {
    const { type, page = 1, limit = 20 } = req.query

    const filter = { user: req.user.userId }
    if (type && ['deposit', 'withdrawal', 'purchase', 'refund'].includes(type)) {
      filter.type = type
    }

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.min(100, Math.max(1, Number(limit)))
    const skip = (pageNum - 1) * limitNum

    const [transactions, total] = await Promise.all([
      WalletTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      WalletTransaction.countDocuments(filter),
    ])

    return sendSuccessResponseData(res, 'Transactions retrieved', {
      transactions: transactions.map((t) => t.toAPI()),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
    })
  } catch (error) {
    console.error('Get transactions error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| WITHDRAW — request withdrawal from wallet
|--------------------------------------------------------------------------
| Body: { amount, bank, accountNumber }
| This creates a pending transaction; actual payout happens via admin or
| a transfer API (Paystack Transfers, etc.)
*/
const withdraw = async (req, res) => {
  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    const { amount, bank, accountNumber } = req.body

    if (!amount || amount < 500) {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(res, 'Minimum withdrawal is ₦500')
    }
    if (!bank || !accountNumber) {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(res, 'bank and accountNumber required')
    }

    const user = await User.findById(req.user.userId).session(session)
    if (!user) {
      await session.abortTransaction()
      session.endSession()
      return sendNotFoundResponse(res, 'User not found')
    }

    if (user.wallet.balance < amount) {
      await session.abortTransaction()
      session.endSession()
      return sendBadRequestResponse(res, 'Insufficient balance')
    }

    // Deduct atomically
    user.wallet.balance -= amount
    await user.save({ session })

    const txn = await WalletTransaction.create(
      [
        {
          user: user._id,
          type: 'withdrawal',
          amount,
          description: `Withdrawal to ${bank} — ${accountNumber}`,
          reference: accountNumber,
          status: 'pending',
          balanceAfter: user.wallet.balance,
        },
      ],
      { session }
    )

    await session.commitTransaction()
    session.endSession()

    // TODO: trigger actual payout via provider (Paystack Transfers, etc.)
    // For now: mark as completed when payout succeeds.

    return sendSuccessResponseData(res, 'Withdrawal requested', {
      transaction: txn[0].toAPI(),
      balance: user.wallet.balance,
    })
  } catch (error) {
    await session.abortTransaction()
    session.endSession()
    console.error('Withdraw error:', error)
    return sendUnauthenticatedErrorResponse(res, error.message)
  }
}

/*
|--------------------------------------------------------------------------
| INTERNAL HELPER — credit wallet (deposits, refunds)
|--------------------------------------------------------------------------
| Call from payment fulfillment, order refund, etc.
| This is atomic. Only credits if not already processed (reference check).
*/
const creditWallet = async ({
  userId,
  amount,
  type = 'deposit',
  description = '',
  reference = '',
  session = null,
}) => {
  const useSession = session || (await mongoose.startSession())
  const isLocalSession = !session
  if (isLocalSession) useSession.startTransaction()

  try {
    // Idempotency — skip if same reference already credited
    if (reference) {
      const existing = await WalletTransaction.findOne({
        reference,
        type,
      }).session(useSession)
      if (existing) {
        if (isLocalSession) {
          await useSession.commitTransaction()
          useSession.endSession()
        }
        return existing
      }
    }

    const user = await User.findById(userId).session(useSession)
    if (!user) throw new Error('User not found')

    user.wallet.balance += amount
    await user.save({ session: useSession })

    const txn = await WalletTransaction.create(
      [
        {
          user: user._id,
          type,
          amount,
          description,
          reference,
          status: 'completed',
          balanceAfter: user.wallet.balance,
        },
      ],
      { session: useSession }
    )

    if (isLocalSession) {
      await useSession.commitTransaction()
      useSession.endSession()
    }

    return txn[0]
  } catch (err) {
    if (isLocalSession) {
      await useSession.abortTransaction()
      useSession.endSession()
    }
    throw err
  }
}

/*
|--------------------------------------------------------------------------
| INTERNAL HELPER — debit wallet (purchases)
|--------------------------------------------------------------------------
| Atomic. Returns false if insufficient balance.
*/
const debitWallet = async ({
  userId,
  amount,
  type = 'purchase',
  description = '',
  reference = '',
  session = null,
}) => {
  const useSession = session || (await mongoose.startSession())
  const isLocalSession = !session
  if (isLocalSession) useSession.startTransaction()

  try {
    // Idempotency — skip if same reference already debited
    if (reference) {
      const existing = await WalletTransaction.findOne({
        reference,
        type,
      }).session(useSession)
      if (existing) {
        if (isLocalSession) {
          await useSession.commitTransaction()
          useSession.endSession()
        }
        return existing
      }
    }

    const user = await User.findById(userId).session(useSession)
    if (!user) throw new Error('User not found')

    if (user.wallet.balance < amount) {
      if (isLocalSession) {
        await useSession.abortTransaction()
        useSession.endSession()
      }
      return null  // insufficient
    }

    user.wallet.balance -= amount
    await user.save({ session: useSession })

    const txn = await WalletTransaction.create(
      [
        {
          user: user._id,
          type,
          amount,
          description,
          reference,
          status: 'completed',
          balanceAfter: user.wallet.balance,
        },
      ],
      { session: useSession }
    )

    if (isLocalSession) {
      await useSession.commitTransaction()
      useSession.endSession()
    }

    return txn[0]
  } catch (err) {
    if (isLocalSession) {
      await useSession.abortTransaction()
      useSession.endSession()
    }
    throw err
  }
}

module.exports = {
  getWallet,
  getTransactions,
  withdraw,
  creditWallet,
  debitWallet,
}