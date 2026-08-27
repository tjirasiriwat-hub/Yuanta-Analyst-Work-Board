-- ===========================================================================
-- Yuanta Analyst Work Board - one-shot database bootstrap
--
-- Paste this whole file into the Neon SQL Editor and press Run.
-- It creates every table, index and trigger the application needs.
--
-- Safe to run once on an empty database. Running it a second time will
-- fail on the existing objects rather than damage anything.
-- ===========================================================================

-- ===========================================================================
-- Yuanta Analyst Work Board - initial schema
-- ===========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------------------
-- Shared helper: keep updated_at in sync (used for optimistic locking)
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Real-time: every write emits a NOTIFY that the Next.js server relays to
-- connected browsers over SSE.
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION notify_board_change() RETURNS trigger AS $$
DECLARE
  payload json;
BEGIN
  payload := json_build_object(
    'entity', TG_ARGV[0],
    'action', lower(TG_OP),
    'at', extract(epoch from now())
  );
  PERFORM pg_notify('board_changes', payload::text);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Analysts (master list)
-- --------------------------------------------------------------------------
CREATE TABLE analysts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT analysts_name_not_blank CHECK (btrim(name) <> '')
);

-- Names must be unique among analysts, case-insensitive, so the team does not
-- end up with "Somchai" and "somchai" as two different people.
CREATE UNIQUE INDEX analysts_name_unique ON analysts (lower(btrim(name)));
CREATE INDEX analysts_active_idx ON analysts (active);

CREATE TRIGGER analysts_set_updated_at BEFORE UPDATE ON analysts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER analysts_notify AFTER INSERT OR UPDATE OR DELETE ON analysts
  FOR EACH STATEMENT EXECUTE FUNCTION notify_board_change('analysts');

-- --------------------------------------------------------------------------
-- Research publications
-- --------------------------------------------------------------------------
CREATE TYPE research_type AS ENUM (
  'company_update',
  'analyst_note',
  'earnings_results',
  'other'
);

CREATE TABLE research_publications (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_date date NOT NULL,
  stock_symbol     text NOT NULL,
  research_type    research_type NOT NULL,
  other_type       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT publications_stock_not_blank CHECK (btrim(stock_symbol) <> ''),
  -- "other_type" is required for (and only for) the Other research type
  CONSTRAINT publications_other_type_required CHECK (
    (research_type = 'other' AND other_type IS NOT NULL AND btrim(other_type) <> '')
    OR (research_type <> 'other' AND other_type IS NULL)
  )
);

CREATE INDEX publications_date_idx ON research_publications (publication_date DESC, stock_symbol ASC);
CREATE INDEX publications_stock_idx ON research_publications (stock_symbol);
CREATE INDEX publications_type_idx ON research_publications (research_type);

CREATE TRIGGER publications_set_updated_at BEFORE UPDATE ON research_publications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER publications_notify AFTER INSERT OR UPDATE OR DELETE ON research_publications
  FOR EACH STATEMENT EXECUTE FUNCTION notify_board_change('publications');

-- --------------------------------------------------------------------------
-- Junction table: a publication can be written by several analysts
-- --------------------------------------------------------------------------
CREATE TABLE research_publication_analysts (
  publication_id uuid NOT NULL REFERENCES research_publications (id) ON DELETE CASCADE,
  analyst_id     uuid NOT NULL REFERENCES analysts (id) ON DELETE RESTRICT,
  position       integer NOT NULL DEFAULT 0,
  PRIMARY KEY (publication_id, analyst_id)
);

CREATE INDEX rpa_analyst_idx ON research_publication_analysts (analyst_id);

CREATE TRIGGER rpa_notify AFTER INSERT OR UPDATE OR DELETE ON research_publication_analysts
  FOR EACH STATEMENT EXECUTE FUNCTION notify_board_change('publications');

-- --------------------------------------------------------------------------
-- Analyst meetings
-- --------------------------------------------------------------------------
CREATE TYPE meeting_type AS ENUM (
  'analyst_meeting',
  'company_visit',
  'company_update',
  'plant_visit'
);

CREATE TABLE meetings (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analyst_id     uuid NOT NULL REFERENCES analysts (id) ON DELETE RESTRICT,
  company_symbol text NOT NULL,
  meeting_date   date NOT NULL,
  meeting_time   time NOT NULL,
  meeting_type   meeting_type NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meetings_company_not_blank CHECK (btrim(company_symbol) <> ''),
  CONSTRAINT meetings_time_window CHECK (
    meeting_time >= TIME '07:00' AND meeting_time <= TIME '20:00'
  )
);

-- Several meetings may share a date/time slot on purpose: no unique index here.
CREATE INDEX meetings_date_time_idx ON meetings (meeting_date, meeting_time);
CREATE INDEX meetings_analyst_idx ON meetings (analyst_id);

CREATE TRIGGER meetings_set_updated_at BEFORE UPDATE ON meetings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER meetings_notify AFTER INSERT OR UPDATE OR DELETE ON meetings
  FOR EACH STATEMENT EXECUTE FUNCTION notify_board_change('meetings');

-- ---------------------------------------------------------------------------
-- Record this migration so a later `npm run db:migrate` knows it already ran
-- and does not try to apply it twice.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO schema_migrations (name) VALUES ('001_init.sql')
  ON CONFLICT (name) DO NOTHING;
