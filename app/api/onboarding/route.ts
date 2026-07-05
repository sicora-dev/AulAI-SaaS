import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { organizations, profiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

const schema = z.object({
  orgName: z.string().min(2).max(100),
});

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id),
    columns: { id: true, organizationId: true },
  });

  if (profile?.organizationId) {
    return NextResponse.json({ error: "Ya tienes un centro asignado" }, { status: 409 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Nombre de centro inválido" }, { status: 400 });
  }

  const { orgName } = parsed.data;

  const [org] = await db.insert(organizations).values({ name: orgName }).returning();

  await db
    .update(profiles)
    .set({ organizationId: org.id, role: "admin" })
    .where(eq(profiles.id, user.id));

  return NextResponse.json({ ok: true, orgId: org.id }, { status: 201 });
}
