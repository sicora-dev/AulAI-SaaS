import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { canManageClass } from "@/lib/db/classAccess";
import { getAuthUser } from "@/lib/supabase/server";
import {
  classMembersTable,
  classes as classesTable,
  examGrades,
  exams,
  profiles,
} from "@/lib/db/schema";

const createSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(4000).optional().nullable(),
  weightPercent: z.number().min(0).max(100).optional().nullable(),
});

async function verifyClassMembership(classId: string, userId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  if (!cls || cls.subject.organizationId !== orgId) return false;

  const membership = await db.query.classMembers.findFirst({
    where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, userId)),
    columns: { classId: true },
  });
  return !!membership;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId } = await params;
  const member = await verifyClassMembership(classId, user.id, user.organizationId);
  if (!member) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const examRows = await db
    .select({
      id: exams.id,
      classId: exams.classId,
      title: exams.title,
      description: exams.description,
      weightPercent: exams.weightPercent,
      createdAt: exams.createdAt,
      createdBy: exams.createdBy,
      authorName: profiles.fullName,
      authorEmail: profiles.email,
    })
    .from(exams)
    .innerJoin(profiles, eq(profiles.id, exams.createdBy))
    .where(eq(exams.classId, classId))
    .orderBy(asc(exams.createdAt));

  if (examRows.length === 0) return NextResponse.json([]);

  if (user.role === "student") {
    const ownGrades = await db
      .select({ examId: examGrades.examId, grade: examGrades.grade, gradedAt: examGrades.gradedAt })
      .from(examGrades)
      .where(and(inArray(examGrades.examId, examRows.map((e) => e.id)), eq(examGrades.studentId, user.id)));

    const ownMap = new Map(ownGrades.map((g) => [g.examId, g]));
    return NextResponse.json(
      examRows.map((e) => ({
        ...e,
        myGrade: ownMap.get(e.id)?.grade ?? null,
        myGradedAt: ownMap.get(e.id)?.gradedAt?.toISOString() ?? null,
      }))
    );
  }

  const gradeRows = await db
    .select({ examId: examGrades.examId, studentId: examGrades.studentId, grade: examGrades.grade, gradedAt: examGrades.gradedAt })
    .from(examGrades)
    .where(inArray(examGrades.examId, examRows.map((e) => e.id)));

  return NextResponse.json(
    examRows.map((e) => ({
      ...e,
      grades: gradeRows
        .filter((g) => g.examId === e.id)
        .map((g) => ({ studentId: g.studentId, grade: g.grade, gradedAt: g.gradedAt?.toISOString() ?? null })),
    }))
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [created] = await db
    .insert(exams)
    .values({
      classId,
      createdBy: user.id,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      weightPercent: parsed.data.weightPercent == null ? null : String(parsed.data.weightPercent),
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}
