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
