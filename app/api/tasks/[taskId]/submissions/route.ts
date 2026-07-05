import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classMembersTable, notifications, profiles, taskClassAssignments, taskSubmissions, tasks } from "@/lib/db/schema";
import { getBlobServiceClient } from "@/lib/azure/blob";
import { randomUUID } from "crypto";
import { extname } from "path";

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
const gradeSchema = z.object({
  submissionId: z.string().uuid(),
  grade: z.number().min(0).max(1000).nullable(),
  feedback: z.string().max(4000).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { taskId } = await params;
  const mine = req.nextUrl.searchParams.get("mine") === "1";

  const classRows = await db
    .select({ classId: taskClassAssignments.classId })
    .from(taskClassAssignments)
    .where(eq(taskClassAssignments.taskId, taskId));
  const classIds = classRows.map((r) => r.classId);
  if (!classIds.length) return NextResponse.json({ submissions: [] });

  // Students can only see their own submissions (with ?mine=1)
  if (user.role === "student") {
    if (!mine) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    const membership = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
    if (!membership.length) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });

    const mySubmissions = await db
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
      .where(and(eq(taskSubmissions.taskId, taskId), eq(taskSubmissions.studentId, user.id)))
      .orderBy(taskSubmissions.submittedAt);

    return NextResponse.json({
      submissions: mySubmissions.map((s) => ({
        ...s,
        hasBlobFile: !!s.hasBlobFile,
        submittedAt: s.submittedAt.toISOString(),
      })),
    });
  }

  // Teachers: must belong to the class
  if (user.role === "teacher") {
    const mine2 = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), eq(classMembersTable.role, "teacher")));
    const teacherClassIds = new Set(mine2.map((r) => r.classId));
    if (!classIds.some((id) => teacherClassIds.has(id))) {
      return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    }
  }

  const submissions = await db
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

  return NextResponse.json({
    submissions: submissions.map((s) => ({
      ...s,
      hasBlobFile: !!s.hasBlobFile,
      submittedAt: s.submittedAt.toISOString(),
    })),
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Solo alumnos pueden entregar" }, { status: 403 });

  const { taskId } = await params;

  const classRows = await db
    .select({ classId: taskClassAssignments.classId })
    .from(taskClassAssignments)
    .where(eq(taskClassAssignments.taskId, taskId));
  const classIds = classRows.map((r) => r.classId);
  if (!classIds.length) return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });

  const membership = await db
    .select({ classId: classMembersTable.classId })
    .from(classMembersTable)
    .where(and(eq(classMembersTable.userId, user.id), inArray(classMembersTable.classId, classIds)));
  if (!membership.length) return NextResponse.json({ error: "Sin acceso a la tarea" }, { status: 403 });

  const contentType = req.headers.get("content-type") ?? "";
  let content: string | null = null;
  let blobPath: string | null = null;
  let blobFileName: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData().catch(() => null);
    if (!formData) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

    const textContent = (formData.get("content") as string | null)?.trim() || null;
    const file = formData.get("file");

    if (!textContent && !(file instanceof File && file.size > 0)) {
      return NextResponse.json({ error: "Debes añadir texto o un archivo" }, { status: 400 });
    }

    content = textContent;

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "Archivo demasiado grande (máx. 50 MB)" }, { status: 413 });
      }
      const ext = extname(file.name) || ".bin";
      const fileId = randomUUID();
      blobPath = `${taskId}/${user.id}/${fileId}${ext}`;
      blobFileName = file.name.replace(/[^a-zA-Z0-9._\-\s]/g, "_").trim() || "entrega";

      const blobClient = getBlobServiceClient();
      const containerClient = blobClient.getContainerClient("task-submissions");
      await containerClient.createIfNotExists();
      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
      const buffer = Buffer.from(await file.arrayBuffer());
      await blockBlobClient.uploadData(buffer, { blobHTTPHeaders: { blobContentType: file.type } });
    }
  } else {
    const body = await req.json().catch(() => null);
    if (!body?.content?.trim()) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    content = String(body.content).trim();
  }

  const [submission] = await db.insert(taskSubmissions).values({
    taskId,
    studentId: user.id,
    content,
    blobPath,
    blobFileName,
  }).returning();

  const teacherRows = await db
    .select({ userId: classMembersTable.userId })
    .from(classMembersTable)
    .where(and(inArray(classMembersTable.classId, classIds), eq(classMembersTable.role, "teacher")));
  const teacherIds = [...new Set(teacherRows.map((r) => r.userId))];
  if (teacherIds.length > 0) {
    const task = await db.query.tasks.findFirst({ where: eq(tasks.id, taskId), columns: { title: true } });
    await db.insert(notifications).values(
      teacherIds.map((userId) => ({
        userId,
        title: `Nueva entrega: ${task?.title ?? "Tarea"}`,
        body: "Un alumno ha enviado su tarea.",
        link: `/clases/${classIds[0]}/tareas/${taskId}`,
      }))
    );
  }

  return NextResponse.json(
    { ...submission, submittedAt: submission.submittedAt.toISOString() },
    { status: 201 }
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { taskId } = await params;
  const parsed = gradeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const classRows = await db
    .select({ classId: taskClassAssignments.classId })
    .from(taskClassAssignments)
    .where(eq(taskClassAssignments.taskId, taskId));
  const classIds = classRows.map((r) => r.classId);
  if (!classIds.length) return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });

  if (user.role === "teacher") {
    const mine = await db
      .select({ classId: classMembersTable.classId })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, user.id), eq(classMembersTable.role, "teacher")));
    const teacherClassIds = new Set(mine.map((r) => r.classId));
    if (!classIds.some((id) => teacherClassIds.has(id))) {
      return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    }
  }

  const submission = await db.query.taskSubmissions.findFirst({
    where: and(eq(taskSubmissions.id, parsed.data.submissionId), eq(taskSubmissions.taskId, taskId)),
    columns: { id: true, studentId: true },
  });
  if (!submission) return NextResponse.json({ error: "Entrega no encontrada" }, { status: 404 });

  const [updated] = await db
    .update(taskSubmissions)
    .set({
      grade: parsed.data.grade == null ? null : String(parsed.data.grade),
      feedback: parsed.data.feedback ?? null,
    })
    .where(eq(taskSubmissions.id, submission.id))
    .returning({
      id: taskSubmissions.id,
      grade: taskSubmissions.grade,
      feedback: taskSubmissions.feedback,
    });

  return NextResponse.json(updated);
}
