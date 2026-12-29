//! End-to-end run of the whole API against the database in `.env`, driving
//! the router in-process (nothing listens on a port). It signs up a throwaway
//! company and deletes it afterwards.
//!
//!   cargo test -- --ignored --nocapture

use axum::{body::Body, http::Request, Router};
use chrono::{Duration, Utc};
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

async fn call(app: &Router, method: &str, path: &str, token: &str, body: Option<Value>) -> (u16, Value) {
    let mut request = Request::builder().method(method).uri(format!("/api/v1{path}"));
    if !token.is_empty() {
        request = request.header("authorization", format!("Bearer {token}"));
    }
    let body = match body {
        Some(value) => {
            request = request.header("content-type", "application/json");
            Body::from(value.to_string())
        }
        None => Body::empty(),
    };
    let response = app.clone().oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status().as_u16();
    let bytes = axum::body::to_bytes(response.into_body(), 20_000_000).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
}

fn check(label: &str, (status, body): (u16, Value), expected: u16) -> Value {
    assert_eq!(status, expected, "{label}: {body}");
    println!("ok  {label}");
    body
}

#[tokio::test]
#[ignore = "writes to the database in .env"]
async fn whole_flow() {
    dotenvy::dotenv().ok();
    std::env::set_var("UPLOAD_DIR", std::env::temp_dir().join("hujii-e2e"));
    std::env::set_var("CLOUDINARY_CLOUD_NAME", "");
    let config = crate::config::Config::from_env();
    let pool = crate::db::init_pool(&config.database_url).await.unwrap();
    let app = crate::app(crate::state::AppState { pool: pool.clone(), config });

    let email = format!("e2e-{}@testco.test", Uuid::new_v4());
    let signup = json!({ "company_name": "E2E Throwaway", "admin_name": "E2E", "email": email, "password": "e2e-password-1" });
    let owner = check("signup", call(&app, "POST", "/auth/company/signup", "", Some(signup.clone())).await, 200);
    let company_id: Uuid = owner["company_id"].as_str().unwrap().parse().unwrap();

    // Run the checks in a task so the throwaway company is removed even if one fails.
    let flow = tokio::spawn(flow(app, email, signup, owner, company_id)).await;

    sqlx::query("DELETE FROM companies WHERE id = $1").bind(company_id).execute(&pool).await.unwrap();
    let _ = std::fs::remove_dir_all(std::env::temp_dir().join("hujii-e2e"));
    flow.unwrap();
}

async fn flow(app: Router, email: String, signup: Value, owner: Value, company_id: Uuid) {
    let admin = owner["token"].as_str().unwrap().to_string();
    let a = admin.as_str();
    check("duplicate email refused", call(&app, "POST", "/auth/company/signup", "", Some(signup)).await, 409);
    check("login", call(&app, "POST", "/auth/company/login", "", Some(json!({"email": email, "password": "e2e-password-1"}))).await, 200);
    check("me", call(&app, "GET", "/company/me", a, None).await, 200);
    check("no token refused", call(&app, "GET", "/company/people", "", None).await, 401);

    let person = check("add person", call(&app, "POST", "/company/employees", a, Some(json!({"name": "Sam Tester"}))).await, 200);
    let person_id = person["id"].as_str().unwrap().to_string();
    let code = check("enrollment code", call(&app, "POST", &format!("/company/employees/{person_id}/enrollment-token"), a, None).await, 200);
    let enroll = json!({"token": code["code"], "hostname": "E2E-PC", "os": "windows"});
    let device = check("enroll", call(&app, "POST", "/device/enroll", "", Some(enroll.clone())).await, 200);
    let d = device["device_token"].as_str().unwrap();
    check("code works once", call(&app, "POST", "/device/enroll", "", Some(enroll)).await, 400);

    check("heartbeat", call(&app, "POST", "/device/heartbeat", d, None).await, 200);
    let plan = check("new company is free", call(&app, "GET", "/company/plan", a, None).await, 200);
    assert_eq!((plan["id"].as_str(), plan["computers"].as_i64()), (Some("free"), Some(1)), "{plan}");
    check("free cannot add rules", call(&app, "POST", "/company/blocklist", a, Some(json!({"pattern": "Steam"}))).await, 402);
    let old = (Utc::now() - Duration::days(10)).format("%Y-%m-%dT%H:%M:%SZ");
    check("free has no old history", call(&app, "GET", &format!("/company/telemetry?from={old}"), a, None).await, 402);
    let pricing = check("pricing is public", call(&app, "GET", "/public/pricing", "", None).await, 200);
    if pricing["paid"] == false {
        let started = check("start a plan free", call(&app, "POST", "/company/billing/checkout", a, Some(json!({"plan": "starter"}))).await, 200);
        assert!(started["checkout_url"].is_null(), "{started}");
    } else {
        let db = sqlx::PgPool::connect(&std::env::var("DATABASE_URL").unwrap()).await.unwrap();
        sqlx::query("INSERT INTO subscriptions (company_id, provider, status, plan) VALUES ($1, 'manual', 'active', 'starter')")
            .bind(company_id).execute(&db).await.unwrap();
    }
    check("forged payment ignored", call(&app, "POST", "/webhooks/chapa", "", Some(json!({"status": "success", "tx_ref": "made-up"}))).await, 200);
    check("add rule", call(&app, "POST", "/company/blocklist", a, Some(json!({"pattern": "Steam"}))).await, 200);
    let rules = check("agent gets rules", call(&app, "GET", "/device/blocklist", d, None).await, 200);
    let mut rules: Vec<&str> = rules.as_array().unwrap().iter().filter_map(Value::as_str).collect();
    rules.sort_unstable();
    assert_eq!(rules, ["facebook", "netflix", "steam", "tiktok"]);

    let now = Utc::now();
    let logs = json!({"logs": [
        {"window_title": "budget - Excel", "executable_name": "Microsoft Excel", "recorded_at": now},
        {"window_title": "YouTube - Chrome", "executable_name": "Google Chrome", "recorded_at": now},
    ]});
    check("telemetry", call(&app, "POST", "/device/telemetry", d, Some(logs)).await, 200);
    let sample = json!({"sampled_at": now, "active_seconds": 60, "idle_seconds": 0, "keystroke_count": 12, "click_count": 3});
    check("activity", call(&app, "POST", "/device/activity", d, Some(sample)).await, 200);

    check("capture request", call(&app, "POST", &format!("/company/devices/{}/capture-now", first_device(&app, a).await), a, None).await, 200);
    let commands = check("agent sees request", call(&app, "GET", "/device/commands", d, None).await, 200);
    let command = commands[0]["id"].as_str().unwrap();
    assert_eq!(commands[0]["kind"], "take_screenshot", "{commands}");
    check("complete request", call(&app, "POST", &format!("/device/commands/{command}/complete"), d, None).await, 200);
    check("signature", call(&app, "GET", "/device/screenshot-upload-signature", d, None).await, 200);

    // Screenshot bytes are not JSON, so this request is built by hand.
    let stamp = now.to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    let upload = Request::post(format!("/api/v1/device/screenshots/upload?trigger=blocklist&taken_at={stamp}"))
        .header("authorization", format!("Bearer {d}"))
        .body(Body::from(b"\x89PNG\r\n\x1a\nfake".to_vec()))
        .unwrap();
    assert_eq!(app.clone().oneshot(upload).await.unwrap().status().as_u16(), 200);
    println!("ok  screenshot upload");

    let from = (now - Duration::hours(1)).to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    let to = (now + Duration::hours(1)).to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    let shots = check("list screenshots", call(&app, "GET", &format!("/company/screenshots?from={from}&to={to}&employee_id={person_id}"), a, None).await, 200);
    let shot = shots[0]["id"].as_str().unwrap();
    let image = Request::get(format!("/api/v1/company/screenshots/{shot}/image"))
        .header("authorization", format!("Bearer {admin}"))
        .body(Body::empty())
        .unwrap();
    assert_eq!(app.clone().oneshot(image).await.unwrap().status().as_u16(), 200);
    println!("ok  screenshot image");
    check("image needs sign-in", call(&app, "GET", &format!("/company/screenshots/{shot}/image"), d, None).await, 401);

    let people = check("people", call(&app, "GET", "/company/people", a, None).await, 200);
    assert_eq!(people[0]["hostname"], "E2E-PC", "{people}");
    let overview = check("overview", call(&app, "GET", &format!("/company/overview?since={from}"), a, None).await, 200);
    assert_eq!(overview["counts"]["online"], 1, "{overview}");
    assert_eq!(overview["counts"]["blocked_today"], 1, "{overview}");
    let report = check("reports", call(&app, "GET", &format!("/company/reports?from={from}&to={to}&tz_offset=180"), a, None).await, 200);
    assert_eq!(report["people"][0]["active_seconds"], 60, "{report}");
    assert!(report["apps"].as_array().unwrap().iter().any(|x| x["classification"] == "unproductive"), "{report}");
    let feed = check("activity search", call(&app, "GET", &format!("/company/telemetry?from={from}&to={to}&q=excel"), a, None).await, 200);
    assert_eq!(feed.as_array().unwrap().len(), 1, "{feed}");

    let category = json!({"pattern": "excel", "classification": "neutral"});
    check("set category", call(&app, "POST", "/company/categories", a, Some(category)).await, 200);
    check("list categories", call(&app, "GET", "/company/categories", a, None).await, 200);
    check("rename company", call(&app, "PATCH", "/company/settings", a, Some(json!({"company_name": "E2E Renamed"}))).await, 200);
    check("subscription", call(&app, "GET", "/company/billing/subscription", a, None).await, 200);
    check("company token is not super", call(&app, "GET", "/super/companies", a, None).await, 403);

    // A platform admin token signed the same way the server signs one.
    let secret = std::env::var("JWT_SECRET").unwrap();
    let db = sqlx::PgPool::connect(&std::env::var("DATABASE_URL").unwrap()).await.unwrap();
    let boss_email = format!("e2e-boss-{}@testco.test", Uuid::new_v4());
    let boss_id: Uuid = sqlx::query_scalar("INSERT INTO super_admins (email, password_hash) VALUES ($1, 'x') RETURNING id")
        .bind(&boss_email)
        .fetch_one(&db)
        .await
        .unwrap();
    let boss = crate::auth::issue_super_admin_token(&secret, boss_id).ok().unwrap();
    check("count a visit", call(&app, "POST", "/public/hit", "", Some(json!({"page": "/not-a-page"}))).await, 200);
    check("insights", call(&app, "GET", "/super/insights?days=7", &boss, None).await, 200);
    check("visits", call(&app, "GET", "/super/visits", &boss, None).await, 200);
    check("public legal page", call(&app, "GET", "/public/legal/privacy", "", None).await, 200);
    check("legal edit needs super-admin", call(&app, "GET", "/super/legal/privacy", a, None).await, 403);
    for path in ["/super/legal/terms", "/super/settings", "/super/stats", "/super/subscriptions", "/super/admins", "/super/audit"] {
        check(path, call(&app, "GET", path, &boss, None).await, 200);
    }
    // Only while pricing is off, so a shared database is left as it was found.
    if pricing["paid"] == false {
        let end = "SELECT current_period_end FROM subscriptions WHERE company_id = $1 AND provider = 'early_access' AND status = 'active'";
        check("company cannot set pricing", call(&app, "PUT", "/super/pricing", a, Some(json!({"paid": true}))).await, 403);
        for paid in [true, false] {
            check("set pricing", call(&app, "PUT", "/super/pricing", &boss, Some(json!({"paid": paid}))).await, 200);
            let ends: Option<chrono::DateTime<Utc>> = sqlx::query_scalar(end).bind(company_id).fetch_one(&db).await.unwrap();
            assert_eq!(ends.is_some(), paid, "early access end date");
            let now = check("pricing reads back", call(&app, "GET", "/public/pricing", "", None).await, 200);
            assert_eq!(now["paid"], paid);
        }
    }
    check("cannot remove self", call(&app, "DELETE", &format!("/super/admins/{boss_id}"), &boss, None).await, 400);
    let new = json!({"company_name": "E2E Made By Admin", "email": format!("e2e-{}@testco.test", Uuid::new_v4()), "password": "e2e-password-2"});
    let made = check("admin creates company", call(&app, "POST", "/super/companies", &boss, Some(new.clone())).await, 200);
    let made_path = format!("/super/companies/{}", made["id"].as_str().unwrap());
    check("update company", call(&app, "PATCH", &made_path, &boss, Some(json!({"name": "E2E Edited", "status": "active", "plan": "business"}))).await, 200);
    let reset = json!({"email": new["email"], "password": "e2e-password-3"});
    check("reset password", call(&app, "POST", &format!("{made_path}/reset-password"), &boss, Some(reset)).await, 200);
    check("new password works", call(&app, "POST", "/auth/company/login", "", Some(json!({"email": new["email"], "password": "e2e-password-3"}))).await, 200);
    check("delete company", call(&app, "DELETE", &made_path, &boss, None).await, 200);
    check("deleted company gone", call(&app, "GET", &made_path, &boss, None).await, 404);
    check("companies list", call(&app, "GET", "/super/companies", &boss, None).await, 200);
    check("company detail", call(&app, "GET", &format!("/super/companies/{company_id}"), &boss, None).await, 200);
    check("suspend", call(&app, "POST", &format!("/super/companies/{company_id}/suspend"), &boss, None).await, 200);
    check("suspended admin blocked", call(&app, "GET", "/company/me", a, None).await, 403);
    check("suspended agent blocked", call(&app, "POST", "/device/heartbeat", d, None).await, 403);
    check("reactivate", call(&app, "POST", &format!("/super/companies/{company_id}/reactivate"), &boss, None).await, 200);

    // Releases are shared by everyone, so publish one older than any real agent
    // (nobody will be offered an install) and withdraw it straight away.
    let release = json!({"version": "0.0.1-e2e", "url": "https://example.com/setup.exe", "signature": "dW50cnVzdGVkIGNvbW1lbnQ6IHRlc3Q=", "notes": "test"});
    check("company cannot publish", call(&app, "POST", "/super/releases", a, Some(release.clone())).await, 403);
    let mut insecure = release.clone();
    insecure["url"] = json!("http://example.com/setup.exe");
    check("plain http refused", call(&app, "POST", "/super/releases", &boss, Some(insecure)).await, 400);
    let before = check("release list", call(&app, "GET", "/super/releases", &boss, None).await, 200);
    if before["releases"].as_array().unwrap().is_empty() {
        check("nothing to update", call(&app, "GET", "/agent/update", "", None).await, 204);
        check("publish", call(&app, "POST", "/super/releases", &boss, Some(release.clone())).await, 200);
        check("same version refused", call(&app, "POST", "/super/releases", &boss, Some(release)).await, 409);
        let update = check("agent sees release", call(&app, "GET", "/agent/update", "", None).await, 200);
        assert_eq!(update["version"], "0.0.1-e2e", "{update}");
        let list = check("release list", call(&app, "GET", "/super/releases", &boss, None).await, 200);
        let id = list["releases"][0]["id"].as_str().unwrap();
        check("withdraw", call(&app, "DELETE", &format!("/super/releases/{id}"), &boss, None).await, 200);
    }

    check("remove person",call(&app, "DELETE", &format!("/company/employees/{person_id}"), a, None).await, 200);
    check("removed agent refused", call(&app, "POST", "/device/heartbeat", d, None).await, 401);
    sqlx::query("DELETE FROM audit_log WHERE actor_email = $1").bind(&boss_email).execute(&db).await.unwrap();
    sqlx::query("DELETE FROM super_admins WHERE id = $1").bind(boss_id).execute(&db).await.unwrap();
    check("removed admin refused", call(&app, "GET", "/super/stats", &boss, None).await, 401);
}

async fn first_device(app: &Router, admin: &str) -> String {
    let (_, devices) = call(app, "GET", "/company/devices", admin, None).await;
    devices[0]["id"].as_str().unwrap().to_string()
}
