const { Schema, model } = require('mongoose');

exports.User = model('User', new Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  isAdmin: { type: Boolean, default: false }
}));

exports.Product = model('Product', new Schema({
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  stock: { type: Number, default: 10, min: 0 },
  image: String,
  description: String
}));

exports.Order = model('Order', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  items: [{ name: String, price: Number, qty: Number }],
  total: Number,
  address: { type: String, required: true }
}, { timestamps: true }));
