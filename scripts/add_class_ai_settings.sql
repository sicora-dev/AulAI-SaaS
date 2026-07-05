CREATE TABLE IF NOT EXISTS class_ai_settings (
  class_id uuid PRIMARY KEY REFERENCES classes(id) ON DELETE CASCADE,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

