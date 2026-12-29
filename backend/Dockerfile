# Build context is this folder (backend/). On Render set Root Directory = backend.
# Rust is pinned: sqlx 0.7 does not compile on the newest toolchains.
FROM rust:1.90-bookworm AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY static ./static
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/target/release/hujii-backend /usr/local/bin/hujii-backend
RUN useradd --system hujii && mkdir uploads && chown hujii uploads
USER hujii
ENV PORT=8080
EXPOSE 8080
CMD ["hujii-backend"]
