const mongoose = require('mongoose');
const { Product } = require('./models');
require('dns').setServers(['8.8.8.8', '1.1.1.1']);
(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  if (!(await Product.countDocuments())) await Product.insertMany([
    { name: 'Canvas backpack', price: 45, description: 'Fits a 15-inch laptop.' },
    { name: 'Ceramic mug', price: 12, description: 'Holds 350 ml.' },
    { name: 'Desk lamp', price: 30, description: 'Adjustable arm, warm light.' }
  ]);
  await mongoose.disconnect();
})();
