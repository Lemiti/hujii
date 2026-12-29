//! What each plan includes. `dashboard/src/lib/plans.ts` shows the same table
//! to customers: change both together.

use axum::{extract::State, routing::get, Json, Router};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::CompanyAdmin;
use crate::error::AppError;
use crate::state::AppState;

#[derive(Serialize, Clone, Copy)]
pub struct Plan {
    pub id: &'static str,
    pub name: &'static str,
    pub price_etb: u32,
    /// `None` means no limit.
    pub max_computers: Option<i64>,
    /// Hours a routine or on-demand screenshot is kept.
    pub retention_hours: i32,
    /// Hours a screenshot taken because of a block rule is kept.
    pub blocked_retention_hours: i32,
    pub on_demand: bool,
    pub exports: bool,
    pub long_reports: bool,
    pub custom_rules: bool,
}

const fn paid(id: &'static str, name: &'static str, price_etb: u32, max_computers: Option<i64>, days: i32) -> Plan {
    Plan {
        id,
        name,
        price_etb,
        max_computers,
        retention_hours: days * 24,
        blocked_retention_hours: days * 24,
        on_demand: true,
        exports: true,
        long_reports: true,
        custom_rules: true,
    }
}

pub const PLANS: [Plan; 4] = [
    Plan {
        id: "free",
        name: "Free",
        price_etb: 0,
        max_computers: Some(3),
        retention_hours: 5,
        blocked_retention_hours: 24,
        on_demand: false,
        exports: false,
        long_reports: false,
        custom_rules: false,
    },
    paid("starter", "Starter", 1500, Some(15), 7),
    paid("business", "Business", 4500, Some(50), 30),
    paid("enterprise", "Enterprise", 12000, None, 90),
];

/// A free company may look back this far: today and yesterday in any time zone.
pub const FREE_HISTORY_HOURS: i64 = 49;

/// Screenshots stay under the old plan this long after a payment lapses, so a
/// late renewal does not erase history.
pub const LAPSE_GRACE_DAYS: i32 = 3;

/// The platform setting an administrator flips to start charging. Until then
/// (the MVP phase) any company can start any plan at no cost.
pub const PAID_SETTING: &str = "paid_plans";

/// The subscription provider of a plan started while pricing was off.
pub const EARLY_ACCESS: &str = "early_access";

pub async fn paid_enabled(pool: &PgPool) -> Result<bool, AppError> {
    let value: Option<String> = sqlx::query_scalar("SELECT value FROM platform_settings WHERE key = $1")
        .bind(PAID_SETTING)
        .fetch_optional(pool)
        .await?;
    Ok(value.as_deref() == Some("true"))
}

#[derive(Serialize)]
struct Pricing {
    paid: bool,
}

async fn pricing(State(state): State<AppState>) -> Result<Json<Pricing>, AppError> {
    Ok(Json(Pricing { paid: paid_enabled(&state.pool).await? }))
}

pub fn public_router() -> Router<AppState> {
    Router::new().route("/pricing", get(pricing))
}

pub fn by_id(id: &str) -> Option<&'static Plan> {
    PLANS.iter().find(|plan| plan.id == id)
}

async fn active_plan(pool: &PgPool, company_id: Uuid, grace_days: i32) -> Result<&'static Plan, AppError> {
    let id: Option<String> = sqlx::query_scalar(
        "SELECT plan FROM subscriptions
         WHERE company_id = $1 AND status = 'active'
           AND (current_period_end IS NULL OR current_period_end > NOW() - make_interval(days => $2))
         ORDER BY created_at DESC LIMIT 1",
    )
    .bind(company_id)
    .bind(grace_days)
    .fetch_optional(pool)
    .await?;
    Ok(id.as_deref().and_then(by_id).unwrap_or(&PLANS[0]))
}

/// The plan whose features the company may use now.
pub async fn for_company(pool: &PgPool, company_id: Uuid) -> Result<&'static Plan, AppError> {
    active_plan(pool, company_id, 0).await
}

/// The plan that decides how long its screenshots are kept.
pub async fn for_retention(pool: &PgPool, company_id: Uuid) -> Result<&'static Plan, AppError> {
    active_plan(pool, company_id, LAPSE_GRACE_DAYS).await
}

/// Where a history query may start. Free companies see today and yesterday.
pub async fn history_from(
    pool: &PgPool,
    company_id: Uuid,
    wanted: Option<chrono::DateTime<chrono::Utc>>,
) -> Result<Option<chrono::DateTime<chrono::Utc>>, AppError> {
    if for_company(pool, company_id).await?.long_reports {
        return Ok(wanted);
    }
    let earliest = chrono::Utc::now() - chrono::Duration::hours(FREE_HISTORY_HOURS);
    require(wanted.is_none_or(|from| from >= earliest), "History older than yesterday")?;
    Ok(Some(wanted.unwrap_or(earliest)))
}

pub fn require(allowed: bool, what: &str) -> Result<(), AppError> {
    if allowed {
        Ok(())
    } else {
        Err(AppError::PlanRequired(format!("{what} is part of the paid plans.")))
    }
}

/// Refuses a new computer once the plan is full. The person's own current
/// computer does not count, so re-enrolling a replacement always works.
pub async fn check_computer_limit(pool: &PgPool, company_id: Uuid, employee_id: Uuid) -> Result<(), AppError> {
    let plan = for_company(pool, company_id).await?;
    let Some(max) = plan.max_computers else { return Ok(()) };
    let used: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active' AND employee_id <> $2",
    )
    .bind(company_id)
    .bind(employee_id)
    .fetch_one(pool)
    .await?;
    if used >= max {
        return Err(AppError::PlanRequired(format!(
            "The {} plan covers {max} computers. Upgrade to add more.",
            plan.name
        )));
    }
    Ok(())
}

#[derive(Serialize)]
struct CompanyPlan {
    #[serde(flatten)]
    plan: Plan,
    computers: i64,
    renews_at: Option<chrono::DateTime<chrono::Utc>>,
}

async fn current(admin: CompanyAdmin, State(state): State<AppState>) -> Result<Json<CompanyPlan>, AppError> {
    let plan = *for_company(&state.pool, admin.company_id).await?;
    let computers = sqlx::query_scalar("SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active'")
        .bind(admin.company_id)
        .fetch_one(&state.pool)
        .await?;
    let renews_at = sqlx::query_scalar(
        "SELECT current_period_end FROM subscriptions
         WHERE company_id = $1 AND status = 'active' AND current_period_end > NOW()
         ORDER BY created_at DESC LIMIT 1",
    )
    .bind(admin.company_id)
    .fetch_optional(&state.pool)
    .await?
    .flatten();
    Ok(Json(CompanyPlan { plan, computers, renews_at }))
}

pub fn router() -> Router<AppState> {
    Router::new().route("/plan", get(current))
}
