import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { subjects, classes as classesTable } from "@/lib/db/schema";
import { eq, count } from "drizzle-orm";
import { SubjectsClient } from "./SubjectsClient";

export const metadata: Metadata = { title: "Asignaturas" };

export default async function AsignaturasPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");
  if (user.role !== "admin") redirect("/dashboard");

  const rows = await db
    .select({
      id: subjects.id,
      name: subjects.name,
      description: subjects.description,
      color: subjects.color,
      createdAt: subjects.createdAt,
      classCount: count(classesTable.id),
    })
    .from(subjects)
    .leftJoin(classesTable, eq(classesTable.subjectId, subjects.id))
    .where(eq(subjects.organizationId, user.organizationId))
    .groupBy(subjects.id)
    .orderBy(subjects.name);

  const canCreate = true;

  return <SubjectsClient subjects={rows} canCreate={canCreate} userRole={user.role} />;
}
