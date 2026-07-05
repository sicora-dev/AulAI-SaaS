import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { profiles, classes as classesTable, classMembersTable, subjects, conversations, messages } from "@/lib/db/schema";
import { eq, and, gte, inArray, sql, desc } from "drizzle-orm";
import { count } from "drizzle-orm";
import { TeacherDashboard } from "./TeacherDashboard";
import { StudentDashboard } from "./StudentDashboard";
import { OrganizationDashboard } from "./OrganizationDashboard";

export const metadata: Metadata = { title: "Inicio" };

export default async function DashboardPage() {
  const authUser = await getAuthUser();
  if (!authUser) redirect("/login");

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, authUser.id),
    with: { organization: true },
  });

  if (!profile) redirect("/login");

  if (profile.role === "admin") {
    const [stats] = await db
      .select({
        totalSubjects: sql<number>`count(distinct ${subjects.id})`,
        totalClasses: sql<number>`count(distinct ${classesTable.id})`,
        totalTeachers: sql<number>`count(distinct case when ${profiles.role} = 'teacher' then ${profiles.id} end)`,
        totalStudents: sql<number>`count(distinct case when ${profiles.role} = 'student' then ${profiles.id} end)`,
      })
      .from(subjects)
      .leftJoin(classesTable, eq(classesTable.subjectId, subjects.id))
      .leftJoin(profiles, eq(profiles.organizationId, subjects.organizationId))
      .where(eq(subjects.organizationId, profile.organizationId!));

    const topClasses = await db
      .select({
        id: classesTable.id,
        name: classesTable.name,
        subjectName: subjects.name,
        studentCount: sql<number>`count(case when ${classMembersTable.role} = 'student' then 1 end)`,
      })
      .from(classesTable)
      .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
      .leftJoin(classMembersTable, eq(classMembersTable.classId, classesTable.id))
      .where(eq(subjects.organizationId, profile.organizationId!))
      .groupBy(classesTable.id, subjects.id)
      .orderBy(desc(sql`count(case when ${classMembersTable.role} = 'student' then 1 end)`))
      .limit(8);

    return (
      <OrganizationDashboard
        centerName={profile.organization?.name ?? "Centro"}
        stats={{
          totalSubjects: Number(stats?.totalSubjects ?? 0),
          totalClasses: Number(stats?.totalClasses ?? 0),
          totalTeachers: Number(stats?.totalTeachers ?? 0),
          totalStudents: Number(stats?.totalStudents ?? 0),
        }}
        topClasses={topClasses.map((c) => ({
          ...c,
          studentCount: Number(c.studentCount ?? 0),
        }))}
      />
    );
  }

  if (profile.role === "student") {
    // Load student's classes
    const studentClasses = await db
      .select({
        id: classesTable.id,
        name: classesTable.name,
        coverPattern: classesTable.coverPattern,
        imageUrl: classesTable.imageUrl,
        subjectName: subjects.name,
        subjectId: subjects.id,
      })
      .from(classMembersTable)
      .innerJoin(classesTable, eq(classMembersTable.classId, classesTable.id))
      .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
      .where(eq(classMembersTable.userId, profile.id));

    return <StudentDashboard profile={profile} classes={studentClasses} />;
  }

  // Teacher/admin: load their classes with member counts
  const teacherClasses = await db
    .select({
      id: classesTable.id,
      name: classesTable.name,
      coverPattern: classesTable.coverPattern,
      imageUrl: classesTable.imageUrl,
      subjectName: subjects.name,
      subjectId: subjects.id,
      memberCount: count(classMembersTable.userId),
    })
    .from(classMembersTable)
    .innerJoin(classesTable, eq(classMembersTable.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(eq(classMembersTable.userId, profile.id))
    .groupBy(classesTable.id, subjects.id);

  const classIds = teacherClasses.map((c) => c.id);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  let questionsThisWeek = 0;
  let insightCards: {
    id: string;
    type: string;
    title: string;
    summary: string;
    evidence?: string;
    isNew?: boolean;
  }[] = [];

  if (classIds.length > 0) {
    const [countRow] = await db
      .select({ total: count(messages.id) })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(
        and(
          eq(messages.role, "user"),
          inArray(conversations.classId, classIds),
          gte(messages.createdAt, since)
        )
      );
    questionsThisWeek = countRow?.total ?? 0;

    const topByClass = await db
      .select({
        classId: conversations.classId,
        className: classesTable.name,
        questions: sql<number>`count(${messages.id})`,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .innerJoin(classesTable, eq(conversations.classId, classesTable.id))
      .where(
        and(
          eq(messages.role, "user"),
          inArray(conversations.classId, classIds),
          gte(messages.createdAt, since)
        )
      )
      .groupBy(conversations.classId, classesTable.name)
      .orderBy(desc(sql`count(${messages.id})`))
      .limit(3);

    insightCards = topByClass.map((row, idx) => ({
      id: `${row.classId}-${idx}`,
      type: "Duda frecuente",
      title: `Actividad alta en ${row.className}`,
      summary: `Se han registrado ${row.questions} preguntas de alumnos en los últimos 7 días.`,
      evidence: `Clase: ${row.className} · ${row.questions} preguntas`,
      isNew: true,
    }));
  }

  return (
    <TeacherDashboard
      profile={profile}
      classes={teacherClasses}
      questionsThisWeek={questionsThisWeek}
      newInsights={insightCards.length}
      insights={insightCards}
    />
  );
}
