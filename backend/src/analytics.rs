//! Platform insights and public-page visit counts. Counts only: a visit keeps
//! a day, a page and a number, with no cookie, address or identifier.

use axum::{
    extract::{Query, State},
    routing::{get, post},
    Json, Router,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::auth::SuperAdmin;
use crate::error::AppError;
use crate::state::AppState;

const PAGES: [&str; 7] = ["/", "/pricing", "/legal/terms", "/legal/privacy", "/legal/eula", "/signin", "/signup"];

pub fn public_router() -> Router<AppState> {
    Router::new().route("/hit", post(hit))
}

pub fn admin_router() -> Router<AppState> {
    Router::new().route("/insights", get(insights)).route("/visits", get(visits))
}

#[derive(Deserialize)]
struct Hit {
    page: String,
}

async fn hit(State(state): State<AppState>, Json(hit): Json<Hit>) -> Result<(), AppError> {
    // Only known pages, so nobody can fill the table with made-up ones.
    if PAGES.contains(&hit.page.as_str()) {
        sqlx::query(
            "INSERT INTO page_views (day, page, views) VALUES (CURRENT_DATE, $1, 1)
             ON CONFLICT (day, page) DO UPDATE SET views = page_views.views + 1",
        )
        .bind(&hit.page)
        .execute(&state.pool)
        .await?;
    }
    Ok(())
}

#[derive(Deserialize)]
struct Range {
    days: Option<i32>,
}

impl Range {
    fn days(&self) -> i32 {
        self.days.filter(|d| [7, 30, 90, 365].contains(d)).unwrap_or(30)
    }
}

#[derive(Serialize)]
struct Kpi {
    label: &'static str,
    value: i64,
    previous: Option<i64>,
}

#[derive(Serialize, sqlx::FromRow)]
struct Point {
    day: NaiveDate,
    value: i64,
}

#[derive(Serialize)]
struct Series {
    label: &'static str,
    points: Vec<Point>,
}

#[derive(Serialize, sqlx::FromRow)]
struct Row {
    label: String,
    value: i64,
}

#[derive(Serialize)]
struct Breakdown {
    title: &'static str,
    rows: Vec<Row>,
}

#[derive(Serialize)]
struct Report {
    days: i32,
    kpis: Vec<Kpi>,
    series: Vec<Series>,
    breakdowns: Vec<Breakdown>,
}

/// Rows in the last `days` days, and in the same length of time before that.
/// `sql` returns one bigint for rows between $1 and $2 days ago.
async fn compare(state: &AppState, label: &'static str, sql: &'static str, days: i32) -> Result<Kpi, AppError> {
    let now: i64 = sqlx::query_scalar(sql).bind(days).bind(0).fetch_one(&state.pool).await?;
    let before: i64 = sqlx::query_scalar(sql).bind(days * 2).bind(days).fetch_one(&state.pool).await?;
    Ok(Kpi { label, value: now, previous: Some(before) })
}

/// A value for every day of the period. `sql` returns (day, value) from $1 days ago.
async fn daily(state: &AppState, label: &'static str, sql: &'static str, days: i32) -> Result<Series, AppError> {
    let query = format!(
        "SELECT g::date AS day, COALESCE(t.value, 0)::bigint AS value
         FROM generate_series(CURRENT_DATE - ($1 - 1), CURRENT_DATE, INTERVAL '1 day') g
         LEFT JOIN ({sql}) t ON t.day = g::date ORDER BY 1"
    );
    let points = sqlx::query_as::<_, Point>(&query).bind(days).fetch_all(&state.pool).await?;
    Ok(Series { label, points })
}

async fn group(state: &AppState, title: &'static str, sql: &'static str, days: i32) -> Result<Breakdown, AppError> {
    let query = if sql.contains("$1") { sqlx::query_as::<_, Row>(sql).bind(days) } else { sqlx::query_as::<_, Row>(sql) };
    Ok(Breakdown { title, rows: query.fetch_all(&state.pool).await? })
}

macro_rules! between {
    ($table:literal, $column:literal) => {
        concat!(
            "SELECT COUNT(*) FROM ", $table, " WHERE ", $column, " >= NOW() - make_interval(days => $1) AND ",
            $column, " < NOW() - make_interval(days => $2)"
        )
    };
}

async fn insights(_admin: SuperAdmin, State(state): State<AppState>, Query(range): Query<Range>) -> Result<Json<Report>, AppError> {
    let days = range.days();
    let kpis = vec![
        compare(&state, "New companies", between!("companies", "created_at"), days).await?,
        compare(&state, "People added", between!("employees", "created_at"), days).await?,
        compare(&state, "Computers enrolled", between!("devices", "enrolled_at"), days).await?,
        compare(&state, "Activity records", between!("telemetry_logs", "recorded_at"), days).await?,
    ];
    let series = vec![
        daily(&state, "New companies", "SELECT created_at::date AS day, COUNT(*) AS value FROM companies WHERE created_at >= CURRENT_DATE - $1 GROUP BY 1", days).await?,
        daily(&state, "Computers enrolled", "SELECT enrolled_at::date AS day, COUNT(*) AS value FROM devices WHERE enrolled_at >= CURRENT_DATE - $1 GROUP BY 1", days).await?,
    ];
    let breakdowns = vec![
        group(&state, "Companies by plan",
            "SELECT COALESCE(s.plan, 'free') AS label, COUNT(*) AS value FROM companies c
             LEFT JOIN LATERAL (SELECT plan FROM subscriptions WHERE company_id = c.id AND status = 'active'
                 AND (current_period_end IS NULL OR current_period_end > NOW()) ORDER BY created_at DESC LIMIT 1) s ON true
             GROUP BY 1 ORDER BY 2 DESC", days).await?,
        group(&state, "Companies by status", "SELECT status AS label, COUNT(*) AS value FROM companies GROUP BY 1 ORDER BY 2 DESC", days).await?,
        group(&state, "Computers by system", "SELECT COALESCE(os, 'unknown') AS label, COUNT(*) AS value FROM devices WHERE status = 'active' GROUP BY 1 ORDER BY 2 DESC", days).await?,
        group(&state, "Largest companies",
            "SELECT c.name AS label, COUNT(d.id) AS value FROM companies c JOIN devices d ON d.company_id = c.id AND d.status = 'active'
             GROUP BY c.id ORDER BY 2 DESC LIMIT 8", days).await?,
    ];
    Ok(Json(Report { days, kpis, series, breakdowns }))
}

macro_rules! visits_between {
    ($condition:literal) => {
        concat!(
            "SELECT COALESCE(SUM(views), 0)::bigint FROM page_views WHERE day > CURRENT_DATE - $1 AND day <= CURRENT_DATE - $2",
            $condition
        )
    };
}

async fn visits(_admin: SuperAdmin, State(state): State<AppState>, Query(range): Query<Range>) -> Result<Json<Report>, AppError> {
    let days = range.days();
    let kpis = vec![
        compare(&state, "Page views", visits_between!(""), days).await?,
        compare(&state, "Home page", visits_between!(" AND page = '/'"), days).await?,
        compare(&state, "Pricing page", visits_between!(" AND page = '/pricing'"), days).await?,
        compare(&state, "Sign-up page", visits_between!(" AND page = '/signup'"), days).await?,
    ];
    let series = vec![
        daily(&state, "Page views", "SELECT day, SUM(views) AS value FROM page_views WHERE day > CURRENT_DATE - $1 GROUP BY 1", days).await?,
        daily(&state, "Sign-up page views", "SELECT day, SUM(views) AS value FROM page_views WHERE page = '/signup' AND day > CURRENT_DATE - $1 GROUP BY 1", days).await?,
    ];
    let breakdowns = vec![group(&state, "Most visited pages",
        "SELECT page AS label, SUM(views)::bigint AS value FROM page_views WHERE day > CURRENT_DATE - $1 GROUP BY 1 ORDER BY 2 DESC", days).await?];
    Ok(Json(Report { days, kpis, series, breakdowns }))
}
