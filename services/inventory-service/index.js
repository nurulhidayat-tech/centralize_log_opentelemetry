const { createLogger } = require('../../shared/telemetry');
const express = require('express');

const app = express();
const logger = createLogger();
const PORT = process.env.PORT || 3002;

const PRICES = { P001: 50000, P002: 75000 };
const stock = { P001: 100, P002: 50 };

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'inventory-service', stock });
});

app.post('/check', (req, res) => {
  const { orderId, productId, quantity } = req.body;

  logger.info('Checking inventory', { orderId, productId, quantity });

  if (productId === 'OUT_OF_STOCK') {
    logger.warn('Product out of stock (simulated)', { orderId, productId });
    return res.status(409).json({ error: 'Product out of stock', productId });
  }

  if (!stock[productId]) {
    logger.warn('Product not found', { orderId, productId });
    return res.status(404).json({ error: 'Product not found', productId });
  }

  if (stock[productId] < quantity) {
    logger.warn('Insufficient stock', { orderId, productId, available: stock[productId], requested: quantity });
    return res.status(409).json({
      error: 'Insufficient stock',
      productId,
      available: stock[productId],
      requested: quantity,
    });
  }

  stock[productId] -= quantity;
  const totalPrice = PRICES[productId] * quantity;

  logger.info('Stock reserved', {
    orderId,
    productId,
    quantity,
    remaining: stock[productId],
    totalPrice,
  });

  return res.json({
    reserved: true,
    productId,
    quantity,
    totalPrice,
    remaining: stock[productId],
  });
});

app.listen(PORT, () => {
  logger.info(`Inventory Service listening on port ${PORT}`);
});
