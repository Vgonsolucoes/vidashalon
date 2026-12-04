FROM node:24-alpine
WORKDIR /app
COPY package.json server.mjs ./
COPY public ./public
ENV PORT=3100
ENV HOST=0.0.0.0
EXPOSE 3100
CMD ["node", "server.mjs"]
