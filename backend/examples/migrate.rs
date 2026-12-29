// Applies any new files in `migrations/` to the database in DATABASE_URL.
//   cargo run --example migrate
// Refuses a database that has no migration history yet (use migrate_empty).
use sqlx::Connection;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    // Neon's pooled host does not hold session locks, which the migrator needs.
    let url = std::env::var("DATABASE_URL")?.replace("-pooler.", ".");
    let mut conn = sqlx::postgres::PgConnection::connect(&url).await?;

    let applied: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM _sqlx_migrations WHERE success")
        .fetch_one(&mut conn)
        .await?;
    if applied == 0 {
        return Err("No migration history here. Use migrate_empty on a new database.".into());
    }

    sqlx::migrate!("./migrations").run(&mut conn).await?;
    let now: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM _sqlx_migrations WHERE success")
        .fetch_one(&mut conn)
        .await?;
    println!("Migrations applied: {} new, {now} in total.", now - applied);
    Ok(())
}
