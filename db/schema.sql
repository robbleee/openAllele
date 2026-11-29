CREATE TABLE IF NOT EXISTS kinfield_seed (
  dataset text PRIMARY KEY,
  families jsonb NOT NULL CHECK (jsonb_typeof(families) = 'array')
);
CREATE TABLE IF NOT EXISTS kinfield_workspaces (
  session_hash text PRIMARY KEY,
  version integer NOT NULL CHECK (version > 0),
  families jsonb NOT NULL CHECK (jsonb_typeof(families) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS kinfield_assessment_revisions (
  session_hash text NOT NULL REFERENCES kinfield_workspaces(session_hash),
  version integer NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  inputs jsonb NOT NULL,
  assessment jsonb NOT NULL,
  PRIMARY KEY (session_hash, version)
);

CREATE TABLE IF NOT EXISTS kinfield_accounts (
 email text PRIMARY KEY,
 workspace_key text UNIQUE NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS kinfield_logins (
 token_hash text PRIMARY KEY,
 email text NOT NULL REFERENCES kinfield_accounts(email),
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS kinfield_login_expiry ON kinfield_logins(expires_at);
CREATE TABLE IF NOT EXISTS kinfield_challenges (
 id text PRIMARY KEY,
 email text NOT NULL,
 verifier text NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS kinfield_challenge_expiry ON kinfield_challenges(expires_at);
CREATE TABLE IF NOT EXISTS kinfield_mail_limits (
 key text PRIMARY KEY,
 hits integer NOT NULL,
 until_at timestamptz NOT NULL
);

ALTER TABLE kinfield_accounts ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE kinfield_accounts ADD COLUMN IF NOT EXISTS email_confirmed_at timestamptz;
