import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { canManageClass } from "@/lib/db/classAccess";
import { getAuthUser } from "@/lib/supabase/server";
import { exams } from "@/lib/db/schema";

const updateSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(4000).nullable().optional(),
  weightPercent: z.number().min(0).max(100).nullable().optional(),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string; examId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId, examId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const existing = await db.query.exams.findFirst({
    where: and(eq(exams.id, examId), eq(exams.classId, classId)),
    columns: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Examen no encontrado" }, { status: 404 });

  const [updated] = await db
    .update(exams)
    .set({
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      weightPercent: parsed.data.weightPercent == null ? null : String(parsed.data.weightPercent),
    })
    .where(eq(exams.id, examId))
    .returning();

  return NextResponse.json(updated);
}
