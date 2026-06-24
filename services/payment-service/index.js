const { createLogger } = require('../../shared/telemetry');
const express = require('express');

const app = express();
const logger = createLogger();
const PORT = process.env.PORT || 3003;

app.use(express.json());

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'payment-service' });
});

app.post('/charge', async (req, res) => {
  const { orderId, userId, productId, amount } = req.body;

  logger.info('Processing payment', { orderId, userId, productId, amount });

  await delay(100);

  if (productId === 'PAYMENT_FAIL') {
    logger.error('Payment failed (simulated)', { orderId, userId, amount });
    return res.status(402).json({ error: 'Payment declined', orderId });
  }

  const transactionId = `TXN-${Date.now()}`;

  logger.info('Payment successful', { orderId, transactionId, amount });

  return res.json({
    paid: true,
    transactionId,
    orderId,
    amount,
  });
});

app.listen(PORT, () => {
  logger.info(`Payment Service listening on port ${PORT}`);
});
