import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { taskSubmissions, taskClassAssignments, classMembersTable } from "@/lib/db/schema";
import { generateDownloadSasUrl } from "@/lib/azure/blob";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string; submissionId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { taskId, submissionId } = await params;

  const submission = await db.query.taskSubmissions.findFirst({
    where: eq(taskSubmissions.id, submissionId),
    columns: { blobPath: true, studentId: true, taskId: true },
  });
  if (!submission?.blobPath || submission.taskId !== taskId) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }

  // Students can only download their own submissions
  if (user.role === "student" && submission.studentId !== user.id) {
    return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  // Teachers/admins must belong to the class
  if (user.role === "teacher") {
    const classRows = await db
      .select({ classId: taskClassAssignments.classId })
      .from(taskClassAssignments)
      .where(eq(taskClassAssignments.taskId, taskId));
    const classIds = classRows.map((r) => r.classId);
    const membership = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
    if (!membership.length) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  const url = await generateDownloadSasUrl("task-submissions", submission.blobPath);
  return NextResponse.redirect(url);
}
