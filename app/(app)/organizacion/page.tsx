import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/supabase/server";
import { OrganizationClient } from "./OrganizationClient";
import { classes as classesTable, classMembersTable, subjects, profiles, invitations } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Organización" };

export default async function OrganizacionPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");
  if (user.role !== "admin") redirect("/dashboard");

  const users = await db.query.profiles.findMany({
    where: eq(profiles.organizationId, user.organizationId),
    orderBy: (p, { asc }) => [asc(p.role), asc(p.fullName), asc(p.email)],
  });
  const initialUsers = await Promise.all(users.map(async (u) => {
    const [teaching] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, u.id), eq(classMembersTable.role, "teacher")));
    const [studying] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, u.id), eq(classMembersTable.role, "student")));
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      teachingClasses: teaching?.total ?? 0,
      studentClasses: studying?.total ?? 0,
    };
  }));

  const classes = await db
    .select({
      id: classesTable.id,
      name: classesTable.name,
      subjectName: subjects.name,
      maxStudents: classesTable.maxStudents,
      studentCount: sql<number>`count(case when ${classMembersTable.role} = 'student' then 1 end)`,
    })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .leftJoin(classMembersTable, eq(classMembersTable.classId, classesTable.id))
    .where(eq(subjects.organizationId, user.organizationId))
    .groupBy(classesTable.id, subjects.id)
    .orderBy(subjects.name, classesTable.name);

  const orgInvites = await db.query.invitations.findMany({
    where: and(eq(invitations.organizationId, user.organizationId), isNull(invitations.classId)),
    orderBy: (inv, { desc }) => [desc(inv.createdAt)],
  });

  return (
    <OrganizationClient
      initialUsers={initialUsers}
      initialInvites={orgInvites.map((inv) => ({
        id: inv.id,
        code: inv.code,
        role: inv.role,
        maxUses: inv.maxUses,
        useCount: inv.useCount,
        expiresAt: inv.expiresAt.toISOString(),
      }))}
      classes={classes.map((c) => ({
        ...c,
        studentCount: Number(c.studentCount ?? 0),
      }))}
    />
  );
}
