// One-off helper: dumps the current table list and any sqlx migration
// history from the dev database, to diagnose a failed migration run.
use sqlx::Row;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let database_url = std::env::var("DATABASE_URL").expect("DATABASE_URL must be set");
    let pool = sqlx::postgres::PgPoolOptions::new().max_connections(1).connect(&database_url).await?;

    println!("-- tables --");
    let tables = sqlx::query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")
        .fetch_all(&pool)
        .await?;
    for t in &tables {
        println!("{}", t.get::<String, _>("tablename"));
    }

    let has_migrations: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='_sqlx_migrations')",
    )
    .fetch_one(&pool)
    .await?;
    if has_migrations {
        println!("\n-- _sqlx_migrations --");
        let rows = sqlx::query("SELECT version, description, success FROM _sqlx_migrations ORDER BY version")
            .fetch_all(&pool)
            .await?;
        for r in &rows {
            println!(
                "{} | {} | success={}",
                r.get::<i64, _>("version"),
                r.get::<String, _>("description"),
                r.get::<bool, _>("success")
            );
        }
    } else {
        println!("\n(no _sqlx_migrations table)");
    }

    for t in ["telemetry_logs", "devices", "employees"] {
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=$1)",
        )
        .bind(t)
        .fetch_one(&pool)
        .await?;
        if exists {
            println!("\n-- columns of {t} --");
            let cols = sqlx::query(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_name=$1 ORDER BY ordinal_position",
            )
            .bind(t)
            .fetch_all(&pool)
            .await?;
            for c in &cols {
                println!("{} ({})", c.get::<String, _>("column_name"), c.get::<String, _>("data_type"));
            }
        }
    }
    Ok(())
}
