CREATE TRIGGER IF NOT EXISTS count_valid_view
AFTER INSERT ON view_events
BEGIN
  INSERT INTO profile_views (profile, total) VALUES (NEW.profile, 1)
  ON CONFLICT(profile) DO UPDATE SET total = total + 1;
END;
