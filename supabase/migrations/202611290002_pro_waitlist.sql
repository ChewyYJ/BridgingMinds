-- One active expression of interest per registered account. No payment or plan change.
CREATE TABLE IF NOT EXISTS mindgarden.pro_waitlist (
 user_id TEXT PRIMARY KEY REFERENCES mindgarden.users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL
);
ALTER TABLE mindgarden.pro_waitlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mindgarden.pro_waitlist FROM PUBLIC,anon,authenticated;
