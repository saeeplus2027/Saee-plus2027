-- One independent training-points balance per authenticated account.
CREATE TABLE IF NOT EXISTS user_training_points (
  user_id TEXT PRIMARY KEY,
  points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Contact number used by the training-courses page.
CREATE TABLE IF NOT EXISTS training_contact_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  phone TEXT NOT NULL DEFAULT ''
);
