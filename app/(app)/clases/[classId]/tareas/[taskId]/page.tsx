import { notFound, redirect } from "next/navigation";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  tasks,
  taskClassAssignments,
  taskSubmissions,
  classMembersTable,
  profiles,
  classes as classesTable,
} from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { TaskDetailClient } from "./TaskDetailClient";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ classId: string; taskId: string }>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const { classId, taskId } = await params;

  // Validate UUID format before any DB query (breaks taint flow from route params)
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(classId) || !UUID_RE.test(taskId)) notFound();

  const [task, cls] = await Promise.all([
    db.query.tasks.findFirst({ where: eq(tasks.id, taskId) }),
    db.query.classes.findFirst({
      where: eq(classesTable.id, classId),
      with: { subject: { columns: { id: true, name: true } } },
    }),
  ]);
  if (!task || !cls) notFound();

  // Verify task belongs to this class
  const assignment = await db.query.taskClassAssignments.findFirst({
    where: and(
      eq(taskClassAssignments.taskId, taskId),
      eq(taskClassAssignments.classId, classId)
    ),
  });
  if (!assignment) notFound();

  // Access check for students
  if (user.role === "student") {
    const membership = await db.query.classMembers.findFirst({
      where: and(
        eq(classMembersTable.classId, classId),
        eq(classMembersTable.userId, user.id)
      ),
      columns: { classId: true },
    });
    if (!membership) notFound();
  }

  // For teachers, verify they belong to this class
  if (user.role === "teacher") {
    const membership = await db.query.classMembers.findFirst({
      where: and(
        eq(classMembersTable.classId, classId),
        eq(classMembersTable.userId, user.id)
      ),
      columns: { classId: true },
    });
    if (!membership) notFound();
  }

  const author = task.createdBy
    ? await db.query.profiles.findFirst({
        where: eq(profiles.id, task.createdBy),
        columns: { fullName: true, email: true },
      })
    : null;

  const isTeacher = user.role === "admin" || user.role === "teacher";

  // Fetch submissions (all for teacher, own for student)
  let submissions: {
    id: string;
    studentId?: string;
    studentName?: string | null;
    studentEmail?: string;
    content: string | null;
    blobFileName: string | null;
    hasBlobFile: boolean;
    submittedAt: string;
    grade: string | null;
    feedback: string | null;
  }[] = [];

  if (isTeacher) {
    const rows = await db
      .select({
        id: taskSubmissions.id,
        studentId: taskSubmissions.studentId,
        studentName: profiles.fullName,
        studentEmail: profiles.email,
        content: taskSubmissions.content,
        blobFileName: taskSubmissions.blobFileName,
        hasBlobFile: taskSubmissions.blobPath,
        submittedAt: taskSubmissions.submittedAt,
        grade: taskSubmissions.grade,
        feedback: taskSubmissions.feedback,
      })
      .from(taskSubmissions)
      .innerJoin(profiles, eq(taskSubmissions.studentId, profiles.id))
      .where(eq(taskSubmissions.taskId, taskId))
      .orderBy(taskSubmissions.submittedAt);

    submissions = rows.map((s) => ({
      ...s,
      hasBlobFile: !!s.hasBlobFile,
      submittedAt: s.submittedAt.toISOString(),
      grade: s.grade,
    }));
  } else {
    const rows = await db
      .select({
        id: taskSubmissions.id,
        content: taskSubmissions.content,
        blobFileName: taskSubmissions.blobFileName,
        hasBlobFile: taskSubmissions.blobPath,
        submittedAt: taskSubmissions.submittedAt,
        grade: taskSubmissions.grade,
        feedback: taskSubmissions.feedback,
      })
      .from(taskSubmissions)
      .where(
        and(
          eq(taskSubmissions.taskId, taskId),
          eq(taskSubmissions.studentId, user.id)
        )
      )
      .orderBy(taskSubmissions.submittedAt);

    submissions = rows.map((s) => ({
      ...s,
      hasBlobFile: !!s.hasBlobFile,
      submittedAt: s.submittedAt.toISOString(),
      grade: s.grade,
    }));
  }

  const totalSubmissions = isTeacher
    ? submissions.length
    : await db.query.taskSubmissions
        .findMany({ where: eq(taskSubmissions.taskId, taskId), columns: { id: true } })
        .then((r) => r.length);

  return (
    <TaskDetailClient
      task={{
        id: task.id,
        title: task.title,
        description: task.description ?? null,
        dueDate: task.dueDate?.toISOString() ?? null,
        points: task.points,
        status: task.status,
        attachmentFileName: task.attachmentFileName ?? null,
        hasAttachment: !!task.attachmentBlobPath,
        authorName: author?.fullName ?? null,
        authorEmail: author?.email ?? null,
        submissionCount: totalSubmissions,
      }}
      classId={classId}
      className={cls.name}
      subjectId={cls.subject.id}
      subjectName={cls.subject.name}
      userRole={user.role}
      initialSubmissions={submissions}
    />
  );
}
