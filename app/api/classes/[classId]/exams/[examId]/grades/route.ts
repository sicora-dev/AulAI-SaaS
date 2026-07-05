import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { canManageClass } from "@/lib/db/classAccess";
import { getAuthUser } from "@/lib/supabase/server";
import { classMembersTable, examGrades, exams } from "@/lib/db/schema";

const gradeSchema = z.object({
  studentId: z.string().uuid(),
  grade: z.number().min(0).max(10).nullable(),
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

  const parsed = gradeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const exam = await db.query.exams.findFirst({
    where: and(eq(exams.id, examId), eq(exams.classId, classId)),
    columns: { id: true },
  });
  if (!exam) return NextResponse.json({ error: "Examen no encontrado" }, { status: 404 });

  const studentMembership = await db.query.classMembers.findFirst({
    where: and(
      eq(classMembersTable.classId, classId),
      eq(classMembersTable.userId, parsed.data.studentId),
      eq(classMembersTable.role, "student")
    ),
    columns: { classId: true },
  });
  if (!studentMembership) return NextResponse.json({ error: "Alumno no pertenece a la clase" }, { status: 409 });

  await db
    .insert(examGrades)
    .values({
      examId,
      studentId: parsed.data.studentId,
      grade: parsed.data.grade == null ? null : String(parsed.data.grade),
      gradedBy: user.id,
      gradedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [examGrades.examId, examGrades.studentId],
      set: {
        grade: parsed.data.grade == null ? null : String(parsed.data.grade),
        gradedBy: user.id,
        gradedAt: new Date(),
      },
    });

  return NextResponse.json({ ok: true });
}
