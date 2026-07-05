import { NextRequest, NextResponse } from "next/server";
import { and, eq, ilike, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const whereBase = and(eq(profiles.organizationId, user.organizationId), ne(profiles.id, user.id));

  const rows = await db.query.profiles.findMany({
    where: q
      ? and(
          whereBase,
          or(ilike(profiles.fullName, `%${q}%`), ilike(profiles.email, `%${q}%`))
        )
      : whereBase,
    columns: { id: true, fullName: true, email: true, role: true },
    limit: 20,
  });

  return NextResponse.json(rows);
}
