// app/v1/models/address.js
const mongoose = require('mongoose')

const AddressSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  label: {
    type: String,
    enum: ['Home', 'Work', 'Other'],
    default: 'Home',
  },
  firstName: { type: String, required: true, trim: true },
  lastName:  { type: String, required: true, trim: true },
  address:   { type: String, required: true, trim: true },
  city:      { type: String, required: true, trim: true },
  state:     { type: String, required: true, trim: true },
  postalCode:{ type: String, required: true, trim: true },
  country:   { type: String, default: 'Nigeria', trim: true },
  phone:     { type: String, default: '', trim: true },
  isDefault: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
})

AddressSchema.methods.toAPI = function () {
  return {
    id: this._id.toString(),
    label: this.label,
    firstName: this.firstName,
    lastName: this.lastName,
    address: this.address,
    city: this.city,
    state: this.state,
    postalCode: this.postalCode,
    country: this.country,
    phone: this.phone,
    isDefault: this.isDefault,
  }
}

module.exports = mongoose.model('Address', AddressSchema)