const { createLogger } = require('../../shared/telemetry');
const express = require('express');

const app = express();
const logger = createLogger();
const PORT = process.env.PORT || 3004;

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'notification-service' });
});

app.post('/send', (req, res) => {
  const { orderId, userId, productId, quantity } = req.body;

  logger.info('Sending order notification', { orderId, userId, productId, quantity });

  const message = `Order ${orderId} confirmed: ${quantity}x ${productId} for user ${userId}`;

  logger.info('Notification sent', { orderId, userId, channel: 'email', message });

  return res.json({
    sent: true,
    orderId,
    userId,
    channel: 'email',
    message,
  });
});

app.listen(PORT, () => {
  logger.info(`Notification Service listening on port ${PORT}`);
});
