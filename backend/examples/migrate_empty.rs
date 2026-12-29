// Applies `migrations/` to a brand-new database. Refuses to run if the database
// already has any table, because the migrations contain DROP TABLE statements.
// Usage: cargo run --example migrate_empty
use sqlx::Connection;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    // Neon's pooled host does not hold session locks, which the migrator needs.
    let url = std::env::var("DATABASE_URL")?.replace("-pooler.", ".");
    let mut conn = sqlx::postgres::PgConnection::connect(&url).await?;

    let tables: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public'")
            .fetch_one(&mut conn)
            .await?;
    if tables != 0 {
        return Err(format!("Refusing: the database already has {tables} table(s).").into());
    }

    sqlx::migrate!("./migrations").run(&mut conn).await?;
    println!("Migrations applied.");
    Ok(())
}
