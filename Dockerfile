FROM oven/bun AS build

WORKDIR /app

# Cache packages installation
COPY package.json package.json
COPY bun.lock bun.lock

RUN bun install --frozen-lockfile

COPY tsconfig.json tsconfig.json

COPY ./src ./src

ENV NODE_ENV=production

RUN bun build \
    --compile \
    --minify \
    --outfile server \
    src/index.ts

FROM gcr.io/distroless/base-debian12:nonroot

WORKDIR /app

COPY --from=build /app/server server

ENV NODE_ENV=production

USER nonroot:nonroot

CMD ["./server"]

EXPOSE 3000
