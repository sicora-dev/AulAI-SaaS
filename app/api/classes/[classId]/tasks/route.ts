import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, tasks, taskClassAssignments, profiles, classMembersTable, notifications, taskSubmissions } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";
import { getBlobServiceClient } from "@/lib/azure/blob";
import { randomUUID } from "crypto";
import { extname } from "path";

const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "application/zip": "zip",
};
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

const schema = z.object({
  title: z.string().min(3).max(180),
  description: z.string().min(3).max(5000),
  dueDate: z.string().datetime().optional(),
  points: z.coerce.number().int().min(1).max(1000).default(100),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { classId } = await params;
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const classRow = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  if (!classRow || classRow.subject.organizationId !== user.organizationId) {
    return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });
  }
  if (user.role === "student") {
    const membership = await db.query.classMembers.findFirst({
      where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      description: tasks.description,
      dueDate: tasks.dueDate,
      points: tasks.points,
      status: tasks.status,
      createdAt: tasks.createdAt,
      attachmentFileName: tasks.attachmentFileName,
      hasAttachment: tasks.attachmentBlobPath,
      authorName: profiles.fullName,
      authorEmail: profiles.email,
    })
    .from(taskClassAssignments)
    .innerJoin(tasks, eq(taskClassAssignments.taskId, tasks.id))
    .innerJoin(classesTable, eq(taskClassAssignments.classId, classesTable.id))
    .innerJoin(profiles, eq(tasks.createdBy, profiles.id))
    .where(eq(taskClassAssignments.classId, classId))
    .orderBy(desc(tasks.createdAt));

  // Fetch all submissions in a single query (avoids N+1)
  const taskIds = rows.map((r) => r.id);
  const allSubmissions = taskIds.length > 0
    ? await db
        .select({ id: taskSubmissions.id, taskId: taskSubmissions.taskId, studentId: taskSubmissions.studentId, submittedAt: taskSubmissions.submittedAt })
        .from(taskSubmissions)
        .where(inArray(taskSubmissions.taskId, taskIds))
    : [];

  // Group by taskId
  const subsByTask = new Map<string, typeof allSubmissions>();
  for (const s of allSubmissions) {
    const arr = subsByTask.get(s.taskId) ?? [];
    arr.push(s);
    subsByTask.set(s.taskId, arr);
  }

  const enriched = rows.map((row) => {
    const subs = subsByTask.get(row.id) ?? [];
    const myLatest = subs.find((s) => s.studentId === user.id);
    return {
      ...row,
      hasAttachment: !!row.hasAttachment,
      submissionCount: subs.length,
      myLatestSubmissionAt: myLatest?.submittedAt?.toISOString() ?? null,
    };
  });

  const res = NextResponse.json(enriched);
  res.headers.set("Cache-Control", "private, max-age=10, stale-while-revalidate=30");
  return res;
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

  const contentType = req.headers.get("content-type") ?? "";
  let title: string, description: string, dueDate: string | undefined, points: number;
  let attachmentBlobPath: string | null = null;
  let attachmentFileName: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData().catch(() => null);
    if (!formData) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

    const parsed = schema.safeParse({
      title: formData.get("title"),
      description: formData.get("description"),
      dueDate: formData.get("dueDate") || undefined,
      points: formData.get("points"),
    });
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    ({ title, description, dueDate, points } = parsed.data);

    const file = formData.get("attachment");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "Archivo demasiado grande (máx. 20 MB)" }, { status: 413 });
      }
      const ext = extname(file.name) || `.${ALLOWED_TYPES[file.type] ?? "bin"}`;
      const fileId = randomUUID();
      attachmentBlobPath = `${classId}/${fileId}${ext}`;
      attachmentFileName = file.name.replace(/[^a-zA-Z0-9._\-\s]/g, "_").trim() || "adjunto";

      const blobClient = getBlobServiceClient();
      const containerClient = blobClient.getContainerClient("task-attachments");
      await containerClient.createIfNotExists();
      const blockBlobClient = containerClient.getBlockBlobClient(attachmentBlobPath);
      const buffer = Buffer.from(await file.arrayBuffer());
      await blockBlobClient.uploadData(buffer, { blobHTTPHeaders: { blobContentType: file.type } });
    }
  } else {
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    ({ title, description, dueDate, points } = parsed.data);
  }

  const [task] = await db.insert(tasks).values({
    createdBy: user.id,
    title,
    description,
    dueDate: dueDate ? new Date(dueDate) : null,
    points,
    status: "published",
    attachmentBlobPath,
    attachmentFileName,
  }).returning();

  await db.insert(taskClassAssignments).values({ taskId: task.id, classId }).onConflictDoNothing();

  const recipients = await db
    .select({ userId: classMembersTable.userId })
    .from(classMembersTable)
    .where(eq(classMembersTable.classId, classId));
  const uniqueIds = [...new Set(recipients.map((r) => r.userId).filter((id) => id !== user.id))];
  if (uniqueIds.length > 0) {
    await db.insert(notifications).values(
      uniqueIds.map((userId) => ({
        userId,
        title: `Nueva tarea: ${task.title}`,
        body: "Se ha publicado una tarea en tu clase.",
        link: `/clases/${classId}/tareas/${task.id}`,
      }))
    );
  }

  return NextResponse.json(task, { status: 201 });
}
