CREATE TABLE profiles (
  handle TEXT PRIMARY KEY,
  owner TEXT UNIQUE,
  content TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0
);
INSERT INTO profiles (handle) VALUES ('cvx');
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  admin INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE login_challenges (
  nonce TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE INDEX challenge_expiry ON login_challenges(expires);
