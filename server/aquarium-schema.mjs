export const AQUARIUM_SCHEMA = `
CREATE TABLE IF NOT EXISTS aquarium_profiles (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1), data TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
`;
