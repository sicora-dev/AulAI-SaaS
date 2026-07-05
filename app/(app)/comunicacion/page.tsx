import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/supabase/server";
import { classes as classesTable, classMembersTable, publicationClassAssignments, publications, subjects, taskClassAssignments, tasks } from "@/lib/db/schema";
import { getManageableClassIds } from "@/lib/db/classAccess";
import { ComunicacionClient } from "./ComunicacionClient";

export const metadata: Metadata = { title: "Comunicación" };

export default async function ComunicacionPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId || user.role === "student") redirect("/dashboard");

  const classIds = await getManageableClassIds(user);
  if (classIds.length === 0) {
    return <div style={{ padding: "32px 40px" }}><h1 className="h-page">Comunicación</h1><p className="text-muted">Sin clases gestionables.</p></div>;
  }

  const classes = await db
    .select({ id: classesTable.id, name: classesTable.name, subjectName: subjects.name })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(inArray(classesTable.id, classIds));

  const initialTasks = await db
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
    .limit(50);

  const initialPublications = await db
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
    .limit(50);

  return (
    <ComunicacionClient
      classes={classes}
      initialTasks={initialTasks.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() }))}
      initialPublications={initialPublications.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() }))}
    />
  );
}
