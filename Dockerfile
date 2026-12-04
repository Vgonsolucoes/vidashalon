FROM node:24-alpine AS deps
WORKDIR /app
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 vida && adduser --system --uid 1001 --ingroup vida vida
COPY --from=build --chown=vida:vida /app/.next/standalone ./
COPY --from=build --chown=vida:vida /app/.next/static ./.next/static
COPY --from=build --chown=vida:vida /app/public ./public
COPY --from=build --chown=vida:vida /app/lib ./lib
COPY --from=build --chown=vida:vida /app/scripts ./scripts
USER vida
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
