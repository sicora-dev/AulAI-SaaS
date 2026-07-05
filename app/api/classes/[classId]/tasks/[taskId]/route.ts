import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { tasks, taskClassAssignments } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";

const updateSchema = z.object({
  title: z.string().min(3).max(180),
  description: z.string().min(3).max(5000),
  dueDate: z.string().datetime().nullable().optional(),
  points: z.coerce.number().int().min(1).max(1000),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string; taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId, taskId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const assignment = await db.query.taskClassAssignments.findFirst({
    where: and(eq(taskClassAssignments.classId, classId), eq(taskClassAssignments.taskId, taskId)),
  });
  if (!assignment) return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });

  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [updated] = await db
    .update(tasks)
    .set({
      title: parsed.data.title,
      description: parsed.data.description,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      points: parsed.data.points,
    })
    .where(eq(tasks.id, taskId))
    .returning();

  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId, taskId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const assignment = await db.query.taskClassAssignments.findFirst({
    where: and(eq(taskClassAssignments.classId, classId), eq(taskClassAssignments.taskId, taskId)),
  });
  if (!assignment) return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });

  await db.delete(tasks).where(eq(tasks.id, taskId));
  return NextResponse.json({ ok: true });
}
