-- Independent training points for each account. The account id is the primary key.
CREATE TABLE IF NOT EXISTS user_training_points (
  user_id TEXT PRIMARY KEY,
  points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Preserve earned points from existing attendance records, grouped by their owner.
-- Existing balances are never overwritten.
INSERT INTO user_training_points (user_id, points)
SELECT user_id, SUM(points_awarded)
FROM training_registrations
WHERE points_awarded > 0
GROUP BY user_id
ON CONFLICT(user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS training_contact_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  phone TEXT NOT NULL DEFAULT ''
);
