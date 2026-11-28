-- Additive aquarium storage. Existing room ownership and layouts remain intact.
CREATE TABLE IF NOT EXISTS mindgarden.aquarium_profiles (
 user_id TEXT PRIMARY KEY REFERENCES mindgarden.users(id) ON DELETE CASCADE,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1), data TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
ALTER TABLE mindgarden.aquarium_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mindgarden.aquarium_profiles FROM PUBLIC, anon, authenticated;
