FROM node:20-alpine

WORKDIR /app

COPY services/inventory-service/package.json ./package.json
COPY shared ./shared
COPY services/inventory-service ./services/inventory-service

RUN npm install --omit=dev

WORKDIR /app/services/inventory-service

ENV SERVICE_NAME=inventory-service
ENV PORT=3002

EXPOSE 3002

CMD ["node", "index.js"]
