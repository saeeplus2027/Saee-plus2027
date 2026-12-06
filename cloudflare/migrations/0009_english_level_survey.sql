-- Saee Plus: English language level survey
CREATE TABLE IF NOT EXISTS english_level_answers (
  user_id TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK(level IN ('beginner', 'intermediate', 'expert')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_english_level_answers_level
  ON english_level_answers(level);
