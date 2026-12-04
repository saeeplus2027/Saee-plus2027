-- Saee Plus performance indexes (safe/idempotent migration).
-- These indexes accelerate existing lookup and listing patterns without
-- changing or deleting any user data.

-- Account session cleanup and account-wide session revocation.
CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry
  ON sessions(expires_at);

-- Password-reset cleanup by account.
CREATE INDEX IF NOT EXISTS idx_resets_user
  ON resets(user_id);

-- Vocational project admin list and public approved-project listing.
CREATE INDEX IF NOT EXISTS idx_vocational_projects_created
  ON vocational_projects(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vocational_projects_status_reviewed
  ON vocational_projects(status, reviewed_at DESC, created_at DESC);

-- Mentor directory sorting and admin listing.
CREATE INDEX IF NOT EXISTS idx_vocational_mentors_active_name
  ON vocational_mentors(active, name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_vocational_mentors_updated
  ON vocational_mentors(updated_at DESC);

-- Per-account discount cooldown lookup.
CREATE INDEX IF NOT EXISTS idx_discount_usage_accounts_user_expiry
  ON discount_usage_accounts(user_id, expires_at);

-- Expiry maintenance for the shared global discount cooldown table.
CREATE INDEX IF NOT EXISTS idx_discount_usage_global_expiry
  ON discount_usage_global(expires_at);
