CREATE TABLE IF NOT EXISTS "organization_chat_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "sender_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "content" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "org_chat_messages_org_created_idx"
  ON "organization_chat_messages" ("organization_id", "created_at");

ALTER TABLE "organization_chat_messages" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organization_chat_messages_select_org_users" ON "organization_chat_messages";
CREATE POLICY "organization_chat_messages_select_org_users"
  ON "organization_chat_messages"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM "profiles" p
      WHERE p."id" = auth.uid()
        AND p."organization_id" = "organization_chat_messages"."organization_id"
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND tablename = 'organization_chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE "organization_chat_messages";
  END IF;
END $$;
