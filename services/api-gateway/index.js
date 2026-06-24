const { createLogger } = require('../../shared/telemetry');
const express = require('express');

const app = express();
const logger = createLogger();
const PORT = process.env.PORT || 3000;
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3001';

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-gateway' });
});

app.post('/api/orders', async (req, res) => {
  const { userId, productId, quantity } = req.body;

  if (!userId || !productId || !quantity) {
    logger.warn('Invalid order request', { body: req.body });
    return res.status(400).json({ error: 'userId, productId, and quantity are required' });
  }

  logger.info('Received order request', { userId, productId, quantity });

  try {
    const response = await fetch(`${ORDER_SERVICE_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, productId, quantity }),
    });

    const data = await response.json();

    if (!response.ok) {
      logger.error('Order service returned error', { status: response.status, data });
      return res.status(response.status).json(data);
    }

    logger.info('Order completed successfully', { orderId: data.orderId, status: data.status });
    return res.status(201).json(data);
  } catch (err) {
    logger.error('Failed to forward order request', { error: err.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  logger.info(`API Gateway listening on port ${PORT}`);
});
