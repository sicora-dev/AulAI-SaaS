import { NextRequest, NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classMembersTable, classes as classesTable, profiles, subjects } from "@/lib/db/schema";

const addSchema = z.object({
  userId: z.string().uuid(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role !== "admin" || !user.organizationId) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const [cls] = await db
    .select({ id: classesTable.id, maxStudents: classesTable.maxStudents, orgId: subjects.organizationId })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(eq(classesTable.id, classId))
    .limit(1);
  if (!cls || cls.orgId !== user.organizationId) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, parsed.data.userId),
    columns: { id: true, organizationId: true, role: true },
  });
  if (!target || target.organizationId !== user.organizationId) return NextResponse.json({ error: "Usuario inválido" }, { status: 404 });

  if (target.role !== "teacher" && target.role !== "student") {
    return NextResponse.json({ error: "El usuario debe tener rol profesor o alumno" }, { status: 409 });
  }

  if (target.role === "student") {
    const [studentsCount] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.classId, classId), eq(classMembersTable.role, "student")));
    if ((studentsCount?.total ?? 0) >= cls.maxStudents) {
      return NextResponse.json({ error: "La clase ya alcanzó su límite de alumnos" }, { status: 409 });
    }
  }

  const [member] = await db.insert(classMembersTable).values({
    classId,
    userId: parsed.data.userId,
    role: target.role,
  }).onConflictDoNothing().returning();

  return NextResponse.json(member ?? { ok: true });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role !== "admin" || !user.organizationId) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId ?? "");
  if (!userId) return NextResponse.json({ error: "Falta userId" }, { status: 400 });

  await db.delete(classMembersTable)
    .where(and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, userId)));

  return NextResponse.json({ ok: true });
}
