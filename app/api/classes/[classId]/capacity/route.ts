import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, count } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable, subjects } from "@/lib/db/schema";

const schema = z.object({
  maxStudents: z.number().int().min(1).max(200),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Solo organización puede modificar clases" }, { status: 403 });

  const { classId } = await params;
  const [cls] = await db
    .select({ id: classesTable.id, organizationId: subjects.organizationId })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(eq(classesTable.id, classId))
    .limit(1);
  if (!cls || cls.organizationId !== user.organizationId) {
    return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [studentsCount] = await db
    .select({ total: count(classMembersTable.id) })
    .from(classMembersTable)
    .where(and(eq(classMembersTable.classId, classId), eq(classMembersTable.role, "student")));
  const occupied = studentsCount?.total ?? 0;
  if (parsed.data.maxStudents < occupied) {
    return NextResponse.json(
      { error: `No puedes fijar un límite menor al número actual de alumnos (${occupied})` },
      { status: 409 }
    );
  }

  const [updated] = await db
    .update(classesTable)
    .set({ maxStudents: parsed.data.maxStudents })
    .where(eq(classesTable.id, classId))
    .returning({ id: classesTable.id, maxStudents: classesTable.maxStudents });

  return NextResponse.json(updated);
}
