FROM node:20-alpine

WORKDIR /app

COPY services/payment-service/package.json ./package.json
COPY shared ./shared
COPY services/payment-service ./services/payment-service

RUN npm install --omit=dev

WORKDIR /app/services/payment-service

ENV SERVICE_NAME=payment-service
ENV PORT=3003

EXPOSE 3003

CMD ["node", "index.js"]
