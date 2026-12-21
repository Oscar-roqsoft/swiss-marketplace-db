// app/v1/services/paymentProviders.js
const crypto = require('crypto')

/*
|--------------------------------------------------------------------------
| PAYSTACK
|--------------------------------------------------------------------------
| Docs: https://paystack.com/docs/api/
| - Init: POST /transaction/initialize
| - Verify: GET /transaction/verify/:reference
| - Webhook signature: HMAC-SHA512 of raw body with secret key
*/
const paystack = {
  baseUrl: 'https://api.paystack.co',

  headers() {
    return {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    }
  },

  async initialize({ email, amount, reference, callbackUrl, metadata }) {
    // Paystack expects amount in kobo (NGN × 100)
    const body = {
      email,
      amount: Math.round(amount * 100),
      reference,
      callback_url: callbackUrl,
      metadata: metadata || {},
      currency: 'NGN',
    }

    const res = await fetch(`${this.baseUrl}/transaction/initialize`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    })

    const data = await res.json()
    if (!data.status) {
      throw new Error(data.message || 'Paystack initialize failed')
    }

    return {
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      providerReference: data.data.reference,
      raw: data,
    }
  },

  async verify(reference) {
    const res = await fetch(`${this.baseUrl}/transaction/verify/${reference}`, {
      method: 'GET',
      headers: this.headers(),
    })

    const data = await res.json()
    if (!data.status) {
      throw new Error(data.message || 'Paystack verify failed')
    }

    return {
      status: data.data.status,       // 'success' | 'failed' | 'abandoned'
      amount: data.data.amount / 100, // back to NGN
      currency: data.data.currency,
      reference: data.data.reference,
      providerReference: data.data.id?.toString(),
      raw: data,
    }
  },

  verifyWebhook(rawBody, signature) {
    const hash = crypto
      .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest('hex')
    return hash === signature
  },
}

/*
|--------------------------------------------------------------------------
| FLUTTERWAVE
|--------------------------------------------------------------------------
| Docs: https://developer.flutterwave.com/docs
| - Init: POST /v3/payments
| - Verify: GET /v3/transactions/:id/verify
| - Webhook: verif-hash header matches secret hash
*/
const flutterwave = {
  baseUrl: 'https://api.flutterwave.com/v3',

  headers() {
    return {
      Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
      'Content-Type': 'application/json',
    }
  },

  async initialize({ email, amount, reference, callbackUrl, metadata, customer }) {
    const body = {
      tx_ref: reference,
      amount,
      currency: 'NGN',
      redirect_url: callbackUrl,
      customer: {
        email,
        name: customer?.name || '',
        phonenumber: customer?.phone || '',
      },
      customizations: {
        title: 'e.mox',
        description: metadata?.description || 'Payment',
      },
      meta: metadata || {},
    }

    const res = await fetch(`${this.baseUrl}/payments`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    })

    const data = await res.json()
    if (data.status !== 'success') {
      throw new Error(data.message || 'Flutterwave initialize failed')
    }

    return {
      authorizationUrl: data.data.link,
      providerReference: reference,
      raw: data,
    }
  },

  async verify(reference) {
    // Flutterwave verify needs the transaction ID (from webhook or callback)
    // We call /transactions/verify_by_reference for our own reference
    const res = await fetch(
      `${this.baseUrl}/transactions/verify_by_reference?tx_ref=${reference}`,
      {
        method: 'GET',
        headers: this.headers(),
      }
    )

    const data = await res.json()
    if (data.status !== 'success') {
      throw new Error(data.message || 'Flutterwave verify failed')
    }

    return {
      status: data.data.status,     // 'successful' | 'failed'
      amount: data.data.amount,
      currency: data.data.currency,
      reference: data.data.tx_ref,
      providerReference: data.data.id?.toString(),
      raw: data,
    }
  },

  verifyWebhook(rawBody, signature) {
    // Flutterwave sends the secret hash directly in the verif-hash header
    // (not a computed HMAC) — compare directly
    return signature === process.env.FLUTTERWAVE_WEBHOOK_SECRET
  },
}

/*
|--------------------------------------------------------------------------
| OPAY
|--------------------------------------------------------------------------
| Docs: https://documentation.opaycheckout.com/
| - Init: POST /api/v3/cashier/initialize
| - Verify: POST /api/v3/cashier/status
| - Webhook: HMAC-SHA512 signature over raw body
| - Requires 5 headers + signature
*/
const opay = {
  baseUrl: process.env.OPAY_BASE_URL || 'https://liveapi.opaycheckout.com',

  signRequest(body, secretKey) {
    return crypto
      .createHmac('sha512', secretKey)
      .update(JSON.stringify(body))
      .digest('hex')
  },

  headers(body, reference) {
    const timestamp = Date.now().toString()
    const nonce = crypto.randomBytes(8).toString('hex')
    const signature = this.signRequest(body, process.env.OPAY_SECRET_KEY)

    return {
      Authorization: `Bearer ${process.env.OPAY_PUBLIC_KEY}`,
      MerchantId: process.env.OPAY_MERCHANT_ID,
      Timestamp: timestamp,
      Nonce: nonce,
      'Content-Type': 'application/json',
      Signature: signature,
    }
  },

  async initialize({ email, amount, reference, callbackUrl, customer }) {
    const body = {
      reference,
      amount: {
        total: Math.round(amount * 100), // OPay uses kobo
        currency: 'NGN',
      },
      callbackUrl,
      returnUrl: callbackUrl,
      userInfo: {
        userId: customer?.id || reference,
        userName: customer?.name || 'Customer',
        userEmail: email,
        userMobile: customer?.phone || '',
      },
      product: {
        name: 'e.mox Order',
        description: 'e.mox Marketplace',
      },
      expireAt: Math.floor((Date.now() + 30 * 60 * 1000) / 1000).toString(),
    }

    const res = await fetch(`${this.baseUrl}/api/v3/cashier/initialize`, {
      method: 'POST',
      headers: this.headers(body, reference),
      body: JSON.stringify(body),
    })

    const data = await res.json()
    if (data.code !== '00000') {
      throw new Error(data.message || 'OPay initialize failed')
    }

    return {
      authorizationUrl: data.data.cashierUrl,
      providerReference: data.data.reference || reference,
      raw: data,
    }
  },

  async verify(reference) {
    const body = {
      merchantId: process.env.OPAY_MERCHANT_ID,
      reference,
    }

    const res = await fetch(`${this.baseUrl}/api/v3/cashier/status`, {
      method: 'POST',
      headers: this.headers(body, reference),
      body: JSON.stringify(body),
    })

    const data = await res.json()
    if (data.code !== '00000') {
      throw new Error(data.message || 'OPay verify failed')
    }

    return {
      status: data.data.status,     // 'SUCCESS' | 'FAIL' | 'CLOSE' | 'PENDING'
      amount: data.data.amount.total / 100,
      currency: data.data.amount.currency,
      reference: data.data.reference,
      providerReference: data.data.reference,
      raw: data,
    }
  },

  verifyWebhook(rawBody, signature) {
    // OPay signs with HMAC-SHA512 over the raw body
    const hash = crypto
      .createHmac('sha512', process.env.OPAY_SECRET_KEY)
      .update(rawBody)
      .digest('hex')
    return hash === signature
  },
}

/*
|--------------------------------------------------------------------------
| REGISTRY
|--------------------------------------------------------------------------
*/
const providers = { paystack, flutterwave, opay }

module.exports = {
  providers,
  getProvider(name) {
    const p = providers[name]
    if (!p) throw new Error(`Unknown payment provider: ${name}`)
    return p
  },
}