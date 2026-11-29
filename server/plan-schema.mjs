export const PLAN_SCHEMA = `
CREATE TABLE IF NOT EXISTS plan_entitlements (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 plan TEXT NOT NULL CHECK(plan IN ('free','pro')),
 valid_until TEXT, customer_id TEXT UNIQUE, subscription_id TEXT UNIQUE,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_usage (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 service_day TEXT NOT NULL, feature TEXT NOT NULL, resource_key TEXT NOT NULL,
 units INTEGER NOT NULL CHECK(units>0), created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,service_day,feature,resource_key)
);
CREATE TABLE IF NOT EXISTS pro_waitlist (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS plan_usage_day ON plan_usage(service_day,feature);
`;
