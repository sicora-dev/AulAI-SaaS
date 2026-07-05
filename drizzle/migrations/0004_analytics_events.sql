CREATE TABLE IF NOT EXISTS "analytics_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "class_id" uuid NOT NULL REFERENCES "classes"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "event_type" text NOT NULL,
  "mode" text NOT NULL,
  "prompt_chars" integer NOT NULL DEFAULT 0,
  "output_items" integer NOT NULL DEFAULT 0,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "analytics_events_org_idx" ON "analytics_events" ("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "analytics_events_class_idx" ON "analytics_events" ("class_id", "created_at");
CREATE INDEX IF NOT EXISTS "analytics_events_user_idx" ON "analytics_events" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "analytics_events_mode_idx" ON "analytics_events" ("mode", "created_at");
