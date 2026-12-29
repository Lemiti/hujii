// One-off helper: `cargo run --example hash_password -- <plain password>`
// Prints an Argon2 hash suitable for inserting directly into
// `super_admins.password_hash` or `company_admins.password_hash`.
use argon2::password_hash::{rand_core::OsRng, PasswordHasher, SaltString};
use argon2::Argon2;

fn main() {
    let password = std::env::args().nth(1).expect("usage: hash_password <plain password>");
    let salt = SaltString::generate(&mut OsRng);
    let hash = Argon2::default().hash_password(password.as_bytes(), &salt).unwrap();
    println!("{hash}");
}
