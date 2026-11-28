-- Retire aquarium from the active application schema without deleting legacy data.
-- The current app uses rooms; no new aquarium state is created or exported.
CREATE SCHEMA IF NOT EXISTS retired_features;
REVOKE ALL ON SCHEMA retired_features FROM PUBLIC, anon, authenticated;
DO $retire_aquarium$
BEGIN
  IF to_regclass('mindgarden.aquarium_profiles') IS NOT NULL THEN
    ALTER TABLE mindgarden.aquarium_profiles SET SCHEMA retired_features;
  END IF;
END
$retire_aquarium$;
REVOKE ALL ON ALL TABLES IN SCHEMA retired_features FROM PUBLIC, anon, authenticated;
