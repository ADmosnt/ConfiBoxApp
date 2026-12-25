FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json index.html playwright.config.ts ./
COPY src/ src/
COPY server/ server/
COPY tests/ tests/
COPY public/ public/
COPY scripts/ scripts/
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production CONFIAPP_HOST=0.0.0.0 PORT=4180 DB_FILE=/data/confiapp.sqlite
RUN mkdir /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/src/domain.ts /app/src/decision.ts /app/src/flow.ts /app/src/mock.ts ./src/
COPY --from=build /app/public/icon-192.png ./public/
USER node
VOLUME ["/data"]
EXPOSE 4180
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","--experimental-strip-types","server/dev.ts"]
