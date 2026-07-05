import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { tasks, taskClassAssignments, taskSubmissions, classMembersTable, profiles } from "@/lib/db/schema";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { taskId } = await params;

  const task = await db.query.tasks.findFirst({
    where: eq(tasks.id, taskId),
  });
  if (!task) return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });

  // Verify user has access to this task via class membership
  const classRows = await db
    .select({ classId: taskClassAssignments.classId })
    .from(taskClassAssignments)
    .where(eq(taskClassAssignments.taskId, taskId));
  const classIds = classRows.map((r) => r.classId);

  if (user.role === "student") {
    const membership = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
    if (!membership.length) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  } else if (user.role === "teacher") {
    const mine = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
    if (!mine.length) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  // Get submission count and author info
  const [author, submissions] = await Promise.all([
    task.createdBy
      ? db.query.profiles.findFirst({ where: eq(profiles.id, task.createdBy), columns: { fullName: true, email: true } })
      : Promise.resolve(null),
    db.query.taskSubmissions.findMany({
      where: eq(taskSubmissions.taskId, taskId),
      columns: { id: true, studentId: true },
    }),
  ]);

  const mySubmissions = submissions.filter((s) => s.studentId === user.id);

  return NextResponse.json({
    id: task.id,
    title: task.title,
    description: task.description,
    dueDate: task.dueDate?.toISOString() ?? null,
    points: task.points,
    status: task.status,
    attachmentFileName: task.attachmentFileName,
    hasAttachment: !!task.attachmentBlobPath,
    createdAt: task.createdAt.toISOString(),
    authorName: author?.fullName ?? null,
    authorEmail: author?.email ?? null,
    submissionCount: submissions.length,
    mySubmissionCount: mySubmissions.length,
    classIds,
  });
}
