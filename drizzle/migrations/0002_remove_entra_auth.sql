-- Migration: Remove Azure Entra ID and local password hash columns
-- Auth is now handled entirely by Supabase Auth.
-- profiles.id = Supabase auth.users.id (UUID specified on insert, no defaultRandom).

ALTER TABLE "profiles" DROP COLUMN IF EXISTS "entra_oid";
ALTER TABLE "profiles" DROP COLUMN IF EXISTS "password_hash";

-- Remove the unique index on entra_oid if it exists
DROP INDEX IF EXISTS "profiles_entra_oid_unique";
