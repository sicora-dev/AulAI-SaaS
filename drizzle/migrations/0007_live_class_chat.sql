CREATE TABLE IF NOT EXISTS "direct_conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "user_a_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "user_b_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "direct_conversations_org_pair_idx"
  ON "direct_conversations" ("organization_id", "user_a_id", "user_b_id");

CREATE TABLE IF NOT EXISTS "direct_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "direct_conversations"("id") ON DELETE cascade,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "sender_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "content" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "direct_messages_conv_created_idx"
  ON "direct_messages" ("conversation_id", "created_at");
CREATE INDEX IF NOT EXISTS "direct_messages_org_created_idx"
  ON "direct_messages" ("organization_id", "created_at");

ALTER TABLE "direct_messages" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "direct_messages_select_org_users" ON "direct_messages";
CREATE POLICY "direct_messages_select_org_users"
  ON "direct_messages"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM "profiles" p
      WHERE p."id" = auth.uid()
        AND p."organization_id" = "direct_messages"."organization_id"
    )
  );

ALTER PUBLICATION supabase_realtime ADD TABLE "direct_messages";
