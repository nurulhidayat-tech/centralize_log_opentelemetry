const { createLogger } = require('../../shared/telemetry');
const express = require('express');
const crypto = require('crypto');

const app = express();
const logger = createLogger();
const PORT = process.env.PORT || 3001;

const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://localhost:3002';
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3004';

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'order-service' });
});

async function callService(url, body, step) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(`${step} failed`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

app.post('/orders', async (req, res) => {
  const { userId, productId, quantity } = req.body;
  const orderId = `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  logger.info('Creating order', { orderId, userId, productId, quantity });

  try {
    const inventory = await callService(
      `${INVENTORY_SERVICE_URL}/check`,
      { orderId, productId, quantity },
      'Inventory check',
    );
    logger.info('Inventory reserved', { orderId, inventory });

    const payment = await callService(
      `${PAYMENT_SERVICE_URL}/charge`,
      { orderId, userId, productId, quantity, amount: inventory.totalPrice },
      'Payment',
    );
    logger.info('Payment processed', { orderId, payment });

    const notification = await callService(
      `${NOTIFICATION_SERVICE_URL}/send`,
      { orderId, userId, productId, quantity },
      'Notification',
    );
    logger.info('Notification sent', { orderId, notification });

    const result = { orderId, status: 'CONFIRMED', userId, productId, quantity };
    logger.info('Order confirmed', result);
    return res.status(201).json(result);
  } catch (err) {
    logger.error('Order failed', {
      orderId,
      step: err.message,
      status: err.status,
      data: err.data,
    });
    return res.status(err.status || 500).json({
      orderId,
      status: 'FAILED',
      error: err.data?.error || err.message,
    });
  }
});

app.listen(PORT, () => {
  logger.info(`Order Service listening on port ${PORT}`);
});
