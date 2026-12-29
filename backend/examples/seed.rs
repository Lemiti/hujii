// Creates a platform super-admin and a test company with an owner account.
//   cargo run --example seed
// Safe to repeat: accounts that already exist are left as they are. Passwords
// are random and printed once; only their Argon2 hashes are stored.
use argon2::password_hash::{rand_core::OsRng, PasswordHasher, SaltString};
use argon2::Argon2;
use rand::Rng;
use sqlx::postgres::PgPoolOptions;

const SUPER_EMAIL: &str = "admin@hujii.test";
const OWNER_EMAIL: &str = "owner@testco.test";

fn password() -> String {
    const ALPHABET: &[u8] = b"abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    (0..14).map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char).collect()
}

fn hash(plain: &str) -> String {
    Argon2::default()
        .hash_password(plain.as_bytes(), &SaltString::generate(&mut OsRng))
        .expect("hashing failed")
        .to_string()
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let pool = PgPoolOptions::new().max_connections(1).connect(&std::env::var("DATABASE_URL")?).await?;

    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM super_admins WHERE email = $1)")
        .bind(SUPER_EMAIL)
        .fetch_one(&pool)
        .await?;
    if exists {
        println!("super-admin already exists: {SUPER_EMAIL}");
    } else {
        let secret = password();
        sqlx::query("INSERT INTO super_admins (email, password_hash) VALUES ($1, $2)")
            .bind(SUPER_EMAIL)
            .bind(hash(&secret))
            .execute(&pool)
            .await?;
        println!("super-admin   {SUPER_EMAIL}   {secret}");
    }

    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM company_admins WHERE email = $1)")
        .bind(OWNER_EMAIL)
        .fetch_one(&pool)
        .await?;
    if exists {
        println!("company owner already exists: {OWNER_EMAIL}");
    } else {
        let secret = password();
        let mut tx = pool.begin().await?;
        let company: uuid::Uuid = sqlx::query_scalar(
            "INSERT INTO companies (name, slug, status) VALUES ('Test Company', 'test-company', 'trial') RETURNING id",
        )
        .fetch_one(&mut *tx)
        .await?;
        sqlx::query("INSERT INTO company_admins (company_id, email, password_hash, role) VALUES ($1, $2, $3, 'owner')")
            .bind(company)
            .bind(OWNER_EMAIL)
            .bind(hash(&secret))
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        println!("company owner {OWNER_EMAIL}   {secret}");
    }
    Ok(())
}
