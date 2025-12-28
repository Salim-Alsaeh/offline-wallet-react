FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache openssl libc6-compat chromium

COPY package.json package-lock.json* ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
