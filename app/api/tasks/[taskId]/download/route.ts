import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { tasks, taskClassAssignments, classMembersTable } from "@/lib/db/schema";
import { generateDownloadSasUrl } from "@/lib/azure/blob";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { taskId } = await params;

  const task = await db.query.tasks.findFirst({
    where: eq(tasks.id, taskId),
    columns: { attachmentBlobPath: true },
  });
  if (!task?.attachmentBlobPath) return NextResponse.json({ error: "Sin adjunto" }, { status: 404 });

  // Verify membership
  const classRows = await db
    .select({ classId: taskClassAssignments.classId })
    .from(taskClassAssignments)
    .where(eq(taskClassAssignments.taskId, taskId));
  const classIds = classRows.map((r) => r.classId);

  if (user.role !== "admin") {
    const membership = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
    if (!membership.length) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  const url = await generateDownloadSasUrl("task-attachments", task.attachmentBlobPath);
  return NextResponse.redirect(url);
}
