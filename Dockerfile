FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json tsup.config.ts vitest.config.ts ./
COPY src ./src
COPY data ./data
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY data ./data
RUN mkdir -p /reports
VOLUME ["/reports"]
ENTRYPOINT ["node", "dist/cli.js"]
CMD ["--help"]
