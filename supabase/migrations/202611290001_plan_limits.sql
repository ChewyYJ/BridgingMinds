-- Server-owned subscription entitlements and daily pilot cost reservations.
CREATE TABLE IF NOT EXISTS mindgarden.plan_entitlements (
 user_id TEXT PRIMARY KEY REFERENCES mindgarden.users(id) ON DELETE CASCADE,
 plan TEXT NOT NULL CHECK(plan IN ('free','pro')),
 valid_until TEXT, customer_id TEXT UNIQUE, subscription_id TEXT UNIQUE,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mindgarden.plan_usage (
 user_id TEXT NOT NULL REFERENCES mindgarden.users(id) ON DELETE CASCADE,
 service_day TEXT NOT NULL, feature TEXT NOT NULL, resource_key TEXT NOT NULL,
 units INTEGER NOT NULL CHECK(units>0), created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,service_day,feature,resource_key)
);
CREATE INDEX IF NOT EXISTS plan_usage_day ON mindgarden.plan_usage(service_day,feature);
ALTER TABLE mindgarden.plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE mindgarden.plan_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mindgarden.plan_entitlements,mindgarden.plan_usage FROM PUBLIC,anon,authenticated;
