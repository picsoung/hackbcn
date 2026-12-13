-- Existing archive records have already been published or hidden by their owners.
ALTER TABLE live_projects ADD COLUMN listing_approved boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE TABLE event_settings (
  event_slug text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  room_code text NOT NULL DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  closes_at timestamptz,
  revision integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE event_resources (
  event_slug text NOT NULL REFERENCES event_settings(event_slug) ON DELETE CASCADE,
  resource text NOT NULL,
  value text NOT NULL,
  UNIQUE(event_slug, resource)
);
--> statement-breakpoint
CREATE TABLE event_participants (
  event_slug text NOT NULL REFERENCES event_settings(event_slug) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES identity_accounts(id) ON DELETE CASCADE,
  verified_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  attempted_at timestamptz,
  UNIQUE(event_slug, account_id)
);
--> statement-breakpoint
-- No public project or count until the builder explicitly submits.
CREATE TABLE event_entries (
  id uuid PRIMARY KEY,
  event_slug text NOT NULL REFERENCES event_settings(event_slug) ON DELETE RESTRICT,
  account_id uuid REFERENCES identity_accounts(id) ON DELETE SET NULL,
  project_key text NOT NULL UNIQUE,
  draft jsonb,
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  demo boolean NOT NULL DEFAULT false,
  presented boolean NOT NULL DEFAULT false,
  CHECK ((submitted_at IS NULL) = (draft IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX event_entries_owner_idx ON event_entries(account_id,event_slug);
--> statement-breakpoint
CREATE INDEX event_entries_demo_idx ON event_entries(event_slug, demo, submitted_at);
--> statement-breakpoint
INSERT INTO event_settings(event_slug) VALUES ('hack-your-gift-2026');
