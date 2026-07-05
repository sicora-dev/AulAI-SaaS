import 'dotenv/config';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';

function redactUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.password) u.password = '***';
    return u.toString();
  } catch {
    return '<invalid-url>';
  }
}

async function main() {
  const dbUrl = (process.env.DATABASE_URL ?? '').trim();
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const serviceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  console.log('DATABASE_URL:', redactUrl(dbUrl));
  console.log('SUPABASE_URL:', supabaseUrl || '<missing>');
  console.log('SERVICE_ROLE_KEY:', serviceRole ? '<present>' : '<missing>');

  if (!dbUrl) {
    console.error('FAIL: DATABASE_URL missing');
    process.exit(1);
  }

  // 1) DNS + TCP + auth + SQL
  try {
    const c = new Client({ connectionString: dbUrl, connectionTimeoutMillis: 8000 });
    await c.connect();
    const r = await c.query('select current_user, current_database(), now()');
    console.log('DB_OK:', r.rows[0]);
    await c.end();
  } catch (e: any) {
    console.error('DB_ERR:', {
      code: e?.code,
      message: e?.message,
      severity: e?.severity,
      detail: e?.detail,
      hint: e?.hint,
      hostname: e?.hostname,
    });
  }

  // 2) Supabase Auth Admin path
  if (supabaseUrl && serviceRole) {
    try {
      const s = createClient(supabaseUrl, serviceRole, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await s.auth.admin.listUsers({ page: 1, perPage: 1 });
      if (error) {
        console.error('AUTH_ERR:', error.message);
      } else {
        console.log('AUTH_OK: users_count_page=', data.users.length);
      }
    } catch (e: any) {
      console.error('AUTH_ERR:', e?.message ?? e);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
