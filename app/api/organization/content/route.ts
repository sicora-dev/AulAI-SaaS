import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  classMembersTable,
  publicationClassAssignments,
  publications,
  taskClassAssignments,
  tasks,
  classes as classesTable,
  subjects,
  notifications,
} from "@/lib/db/schema";
import { getManageableClassIds } from "@/lib/db/classAccess";

const createSchema = z.object({
  type: z.enum(["task", "publication"]),
  classIds: z.array(z.string().uuid()).min(1).max(50),
  title: z.string().min(3).max(180),
  body: z.string().min(3).max(8000),
  dueDate: z.string().datetime().optional(),
  points: z.number().int().min(1).max(1000).optional(),
  pinned: z.boolean().optional(),
});

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId || user.role === "student") {
    return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
  }

  const classIds = await getManageableClassIds(user);
  if (classIds.length === 0) return NextResponse.json({ tasks: [], publications: [] });

  const tasksRows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      createdAt: tasks.createdAt,
      classId: taskClassAssignments.classId,
      className: classesTable.name,
      subjectName: subjects.name,
    })
    .from(taskClassAssignments)
    .innerJoin(tasks, eq(taskClassAssignments.taskId, tasks.id))
    .innerJoin(classesTable, eq(taskClassAssignments.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(inArray(taskClassAssignments.classId, classIds))
    .orderBy(desc(tasks.createdAt))
    .limit(60);

  const pubRows = await db
    .select({
      id: publications.id,
      title: publications.title,
      createdAt: publications.createdAt,
      classId: publicationClassAssignments.classId,
      className: classesTable.name,
      subjectName: subjects.name,
    })
    .from(publicationClassAssignments)
    .innerJoin(publications, eq(publicationClassAssignments.publicationId, publications.id))
    .innerJoin(classesTable, eq(publicationClassAssignments.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(inArray(publicationClassAssignments.classId, classIds))
    .orderBy(desc(publications.createdAt))
    .limit(60);

  return NextResponse.json({ tasks: tasksRows, publications: pubRows, classIds });
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId || user.role === "student") {
    return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const manageable = new Set(await getManageableClassIds(user));
  const targetClassIds = parsed.data.classIds.filter((id) => manageable.has(id));
  if (targetClassIds.length === 0) return NextResponse.json({ error: "No hay clases válidas" }, { status: 403 });

  if (parsed.data.type === "task") {
    const [task] = await db.insert(tasks).values({
      createdBy: user.id,
      title: parsed.data.title,
      description: parsed.data.body,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      points: parsed.data.points ?? 100,
      status: "published",
    }).returning();

    await db.insert(taskClassAssignments).values(
      targetClassIds.map((classId) => ({ taskId: task.id, classId }))
    ).onConflictDoNothing();

    await fanoutNotifications(user.id, targetClassIds, `Nueva tarea: ${parsed.data.title}`, "/dashboard");
    return NextResponse.json({ ok: true, id: task.id }, { status: 201 });
  }

  const [publication] = await db.insert(publications).values({
    createdBy: user.id,
    title: parsed.data.title,
    body: parsed.data.body,
    pinned: parsed.data.pinned ?? false,
  }).returning();

  await db.insert(publicationClassAssignments).values(
    targetClassIds.map((classId) => ({ publicationId: publication.id, classId }))
  ).onConflictDoNothing();

  await fanoutNotifications(user.id, targetClassIds, `Nueva publicación: ${parsed.data.title}`, "/dashboard");
  return NextResponse.json({ ok: true, id: publication.id }, { status: 201 });
}

async function fanoutNotifications(actorId: string, classIds: string[], title: string, link: string) {
  const recipients = await db
    .select({ userId: classMembersTable.userId })
    .from(classMembersTable)
    .where(inArray(classMembersTable.classId, classIds));
  const uniqueIds = [...new Set(recipients.map((r) => r.userId).filter((id) => id !== actorId))];
  if (!uniqueIds.length) return;
  await db.insert(notifications).values(
    uniqueIds.map((userId) => ({
      userId,
      title,
      body: "Revisa el contenido nuevo en tus clases.",
      link,
    }))
  );
}
