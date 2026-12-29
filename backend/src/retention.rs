//! Permanently deletes screenshots that have outlived their plan's retention.
//! Listings already hide them, so a delay here never shows expired images.

use std::time::Duration;

use uuid::Uuid;

use crate::plans::{LAPSE_GRACE_DAYS, PLANS};
use crate::state::AppState;

const EVERY: Duration = Duration::from_secs(5 * 60);
const BATCH: i64 = 100;

pub fn start(state: AppState) {
    tokio::spawn(async move {
        let mut timer = tokio::time::interval(EVERY);
        loop {
            timer.tick().await;
            match sweep(&state).await {
                Ok(0) => {}
                Ok(deleted) => tracing::info!("retention: deleted {deleted} expired screenshots"),
                Err(error) => tracing::warn!("retention sweep failed: {error}"),
            }
        }
    });
}

pub async fn sweep(state: &AppState) -> Result<usize, sqlx::Error> {
    let ids: Vec<&str> = PLANS.iter().map(|p| p.id).collect();
    let hours: Vec<i32> = PLANS.iter().map(|p| p.retention_hours).collect();
    let blocked: Vec<i32> = PLANS.iter().map(|p| p.blocked_retention_hours).collect();
    let mut total = 0;
    loop {
        let expired: Vec<(Uuid, String)> = sqlx::query_as(
            "SELECT s.id, s.cloudinary_public_id
             FROM screenshots s
             JOIN devices d ON d.id = s.device_id
             LEFT JOIN LATERAL (
                 SELECT plan FROM subscriptions
                 WHERE company_id = d.company_id AND status = 'active'
                   AND (current_period_end IS NULL OR current_period_end > NOW() - make_interval(days => $4))
                 ORDER BY created_at DESC LIMIT 1
             ) sub ON true
             JOIN UNNEST($1::text[], $2::int[], $3::int[]) AS p(plan, hours, blocked_hours)
               ON p.plan = COALESCE(sub.plan, 'free')
             WHERE s.uploaded_at < NOW() - make_interval(hours =>
                   CASE WHEN s.trigger = 'blocklist' THEN p.blocked_hours ELSE p.hours END)
             ORDER BY s.uploaded_at
             LIMIT $5",
        )
        .bind(&ids)
        .bind(&hours)
        .bind(&blocked)
        .bind(LAPSE_GRACE_DAYS)
        .bind(BATCH)
        .fetch_all(&state.pool)
        .await?;

        let found = expired.len();
        let mut deleted = 0;
        for (id, public_id) in expired {
            // Keep the row if the image could not be removed, to try again later.
            if crate::media::delete_image(&state.config, &public_id).await {
                sqlx::query("DELETE FROM screenshots WHERE id = $1").bind(id).execute(&state.pool).await?;
                deleted += 1;
            }
        }
        total += deleted;
        if found < BATCH as usize || deleted == 0 {
            return Ok(total);
        }
    }
}
