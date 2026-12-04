# Desarrollo de Hondana. Todos los comandos de npm se ejecutan aquí dentro.
FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev"]
