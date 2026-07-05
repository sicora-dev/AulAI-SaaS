import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const rows = await db.query.notifications.findMany({
    where: eq(notifications.userId, user.id),
    orderBy: (n, { desc: d }) => [d(n.createdAt)],
    limit: 30,
  });
  const unread = rows.filter((r) => !r.readAt).length;
  return NextResponse.json({ unread, notifications: rows });
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const markAll = !!body?.markAll;
  if (markAll) {
    await db.update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
}
