FROM node:24-slim AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/ui/package.json apps/ui/
RUN npm install --include-workspace-root --workspace=@cuecard/shared --workspace=@cuecard/api --workspace=@cuecard/ui
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/ui apps/ui
RUN npm run build -w @cuecard/shared && npm run build -w @cuecard/api && npm run build -w @cuecard/ui

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/ui/dist ./apps/ui/dist
EXPOSE 8080
CMD ["node", "apps/api/dist/server.js"]
