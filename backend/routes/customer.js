const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');

// Get all available products
router.get('/products', customerController.getProducts);

// Basket management
router.post('/basket', customerController.createBasket);
router.post('/basket/add', customerController.addToBasket);
router.get('/basket/:basketId', customerController.getBasket);
router.delete('/basket/remove', customerController.removeFromBasket);

// Invoice and payment
router.post('/invoice', customerController.createInvoice);
router.get('/invoice/:invoiceId/payment', customerController.checkPayment);
router.post('/qr/direct', customerController.getDirectPaymentQR);

module.exports = router;