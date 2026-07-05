import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { subjects, classes as classesTable, classMembersTable } from "@/lib/db/schema";
import { eq, and, count } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ subjectId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const { subjectId } = await params;

  const subject = await db.query.subjects.findFirst({
    where: and(eq(subjects.id, subjectId), eq(subjects.organizationId, user.organizationId)),
  });

  if (!subject) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const subjectClasses = await db
    .select({
      id: classesTable.id,
      name: classesTable.name,
      coverPattern: classesTable.coverPattern,
      createdAt: classesTable.createdAt,
      memberCount: count(classMembersTable.userId),
    })
    .from(classesTable)
    .leftJoin(classMembersTable, eq(classMembersTable.classId, classesTable.id))
    .where(eq(classesTable.subjectId, subjectId))
    .groupBy(classesTable.id)
    .orderBy(classesTable.name);

  return NextResponse.json({ ...subject, classes: subjectClasses });
}
