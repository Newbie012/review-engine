FROM node:24-slim AS build
WORKDIR /app
RUN npm install --global pnpm@11.11.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY src src
RUN pnpm build && pnpm prune --prod

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/src/dashboard/dist src/dashboard/dist
COPY src/settings src/settings
COPY src/server src/server
USER 1000
EXPOSE 3000
CMD ["node", "src/server/node.ts"]
