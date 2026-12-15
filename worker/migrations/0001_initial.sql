CREATE TABLE IF NOT EXISTS rsvps (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  attendance TEXT NOT NULL CHECK (attendance IN ('attending', 'declined')),
  party_size INTEGER NOT NULL DEFAULT 0 CHECK (party_size >= 0 AND party_size <= 10),
  guest_names TEXT NOT NULL DEFAULT '',
  dietary_requirements TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rsvps_created_at ON rsvps(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rsvps_attendance ON rsvps(attendance);

CREATE TABLE IF NOT EXISTS wishes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wishes_created_at ON wishes(created_at DESC);

CREATE TABLE IF NOT EXISTS schedule_items (
  id TEXT PRIMARY KEY,
  time TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL UNIQUE
);

INSERT OR IGNORE INTO schedule_items (id, time, title, position) VALUES
  ('arrival', '12:00', 'Guest arrival & welcome drinks', 0),
  ('ceremony', '12:30', 'Wedding ceremony', 1),
  ('photographs', '13:30', 'Family photographs & canapés', 2),
  ('entrance', '14:30', 'Newlyweds’ grand entrance', 3),
  ('lunch', '15:00', 'Lunch, speeches & toasts', 4),
  ('cake', '16:30', 'Cake cutting & first dance', 5),
  ('dance-floor', '17:00', 'Celebration on the dance floor', 6),
  ('farewell', '18:00', 'A beautiful farewell', 7);
