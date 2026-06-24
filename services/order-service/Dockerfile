FROM node:20-alpine

WORKDIR /app

COPY services/order-service/package.json ./package.json
COPY shared ./shared
COPY services/order-service ./services/order-service

RUN npm install --omit=dev

WORKDIR /app/services/order-service

ENV SERVICE_NAME=order-service
ENV PORT=3001

EXPOSE 3001

CMD ["node", "index.js"]
