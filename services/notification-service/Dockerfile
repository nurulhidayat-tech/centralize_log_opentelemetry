FROM node:20-alpine

WORKDIR /app

COPY services/notification-service/package.json ./package.json
COPY shared ./shared
COPY services/notification-service ./services/notification-service

RUN npm install --omit=dev

WORKDIR /app/services/notification-service

ENV SERVICE_NAME=notification-service
ENV PORT=3004

EXPOSE 3004

CMD ["node", "index.js"]
