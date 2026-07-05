DO $$ BEGIN
  CREATE TYPE "task_status" AS ENUM ('draft', 'published', 'closed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "tasks"
ADD COLUMN IF NOT EXISTS "points" integer NOT NULL DEFAULT 100,
ADD COLUMN IF NOT EXISTS "status" "task_status" NOT NULL DEFAULT 'published';

CREATE TABLE IF NOT EXISTS "publications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "created_by" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "pinned" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "publication_class_assignments" (
  "publication_id" uuid NOT NULL REFERENCES "publications"("id") ON DELETE CASCADE,
  "class_id" uuid NOT NULL REFERENCES "classes"("id") ON DELETE CASCADE,
  PRIMARY KEY ("publication_id", "class_id")
);
