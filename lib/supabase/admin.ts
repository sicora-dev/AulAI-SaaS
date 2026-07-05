import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase Admin client — uses the service role key.
 * The "server-only" import above causes a build-time error if this module is
 * ever imported from a Client Component, preventing accidental key exposure.
 */
export function createSupabaseAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
