// `sqlx::migrate!` embeds the migration files at compile time; without this,
// adding a file would not rebuild the migration runner.
fn main() {
    println!("cargo:rerun-if-changed=migrations");
}
