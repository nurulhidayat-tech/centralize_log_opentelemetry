FROM node:20-alpine

WORKDIR /app

COPY services/api-gateway/package.json ./package.json
COPY shared ./shared
COPY services/api-gateway ./services/api-gateway

RUN npm install --omit=dev

WORKDIR /app/services/api-gateway

ENV SERVICE_NAME=api-gateway
ENV PORT=3000

EXPOSE 3000

CMD ["node", "index.js"]
