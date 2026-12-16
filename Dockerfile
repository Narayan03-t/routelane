FROM node:22-alpine

LABEL org.opencontainers.image.title="Routelane"
LABEL org.opencontainers.image.description="Routelane payment orchestration API"

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src

EXPOSE 3000

CMD ["npm", "start"]
