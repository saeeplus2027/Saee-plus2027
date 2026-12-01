-- Training catalogue and registration workflow. Points are isolated by user_id.
CREATE TABLE IF NOT EXISTS training_courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL DEFAULT 0,
  location TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  discount_percent INTEGER NOT NULL DEFAULT 50,
  discount_points INTEGER NOT NULL DEFAULT 0,
  full_points INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS training_registrations (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attendance TEXT NOT NULL DEFAULT 'unmarked',
  points_awarded INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  points_spent INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE(course_id, user_id),
  FOREIGN KEY(course_id) REFERENCES training_courses(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_training_registrations_user
  ON training_registrations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_training_registrations_course
  ON training_registrations(course_id, status);

CREATE TABLE IF NOT EXISTS user_training_points (
  user_id TEXT PRIMARY KEY,
  points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS training_contact_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  phone TEXT NOT NULL DEFAULT ''
);
