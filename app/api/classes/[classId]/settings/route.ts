import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";

const schema = z.object({
  name: z.string().min(2).max(120),
  coverPattern: z.number().int().min(1).max(4),
  maxStudents: z.number().int().min(1).max(200),
  archived: z.boolean(),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [updated] = await db
    .update(classesTable)
    .set({
      name: parsed.data.name,
      coverPattern: parsed.data.coverPattern,
      maxStudents: parsed.data.maxStudents,
      archived: parsed.data.archived,
    })
    .where(eq(classesTable.id, classId))
    .returning();

  return NextResponse.json(updated);
}
