import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable, subjects } from "@/lib/db/schema";

export async function canManageClass(user: {
  id: string;
  role: "admin" | "teacher" | "student";
  organizationId?: string;
}, classId: string) {
  if (!user.organizationId || user.role === "student") return false;

  const [row] = await db
    .select({
      classId: classesTable.id,
      orgId: subjects.organizationId,
    })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(eq(classesTable.id, classId))
    .limit(1);

  if (!row || row.orgId !== user.organizationId) return false;
  if (user.role === "admin") return true;

  const membership = await db.query.classMembers.findFirst({
    where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, user.id)),
    columns: { classId: true },
  });
  return !!membership;
}

export async function getManageableClassIds(user: {
  id: string;
  role: "admin" | "teacher" | "student";
  organizationId?: string;
}) {
  if (!user.organizationId || user.role === "student") return [];

  if (user.role === "admin") {
    const rows = await db
      .select({ classId: classesTable.id })
      .from(classesTable)
      .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
      .where(eq(subjects.organizationId, user.organizationId));
    return rows.map((r) => r.classId);
  }

  const rows = await db
    .select({ classId: classMembersTable.classId })
    .from(classMembersTable)
    .where(eq(classMembersTable.userId, user.id));
  return rows.map((r) => r.classId);
}
