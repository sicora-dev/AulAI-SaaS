import type { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles, classes as classesTable, classMembersTable, subjects } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { AppShell } from "@/components/layout/AppShell";

/** Cache sidebar classes per user for 30 seconds to avoid re-fetching on every RSC navigation */
function getNavClasses(userId: string, orgId: string, role: string) {
  return unstable_cache(
    async () => {
      if (role === "admin") {
        return db
          .select({ id: classesTable.id, name: classesTable.name, subject: subjects.name })
          .from(classesTable)
          .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
          .where(eq(subjects.organizationId, orgId));
      }
      return db
        .select({ id: classesTable.id, name: classesTable.name, subject: subjects.name })
        .from(classMembersTable)
        .innerJoin(classesTable, eq(classMembersTable.classId, classesTable.id))
        .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
        .where(and(eq(classMembersTable.userId, userId), eq(subjects.organizationId, orgId)));
    },
    [`nav-classes-${userId}`],
    { revalidate: 30, tags: [`user-classes-${userId}`] }
  )();
}

export const metadata: Metadata = {
  title: {
    template: "AulAI — %s",
    default: "AulAI",
  },
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const authUser = await getAuthUser();
  if (!authUser) redirect("/login");

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, authUser.id),
    with: { organization: true },
  });

  if (!profile) redirect("/login");
  if (!profile.organizationId) redirect("/onboarding");

  const userClasses = await getNavClasses(profile.id, profile.organizationId, profile.role);

  return (
    <ThemeProvider>
      <AppShell
        role={profile.role as "admin" | "teacher" | "student"}
        userName={profile.fullName ?? authUser.email ?? "Usuario"}
        userMeta={
          profile.role === "student"
            ? "Alumno"
            : profile.role === "teacher"
            ? "Profesor"
            : "Organización"
        }
        avatarUrl={profile.avatarUrl ?? null}
        classes={userClasses}
      >
        {children}
      </AppShell>
    </ThemeProvider>
  );
}
