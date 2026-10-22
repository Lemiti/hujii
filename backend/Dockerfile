# Standard single-stage Rust build (unoptimized)
FROM rust:1.80

WORKDIR /usr/src/app

# Copy the entire workspace source code directly into the container
COPY . .

# Build the release binary without cache layers or multi-stage optimization
RUN cd backend && cargo build --release

# Set environment variables
ENV PORT=8080

EXPOSE 8080

# Run the unoptimized compiled binary directly
CMD ["./backend/target/release/hujii-backend"]
