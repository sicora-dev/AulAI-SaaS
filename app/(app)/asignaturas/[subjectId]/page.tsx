import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/db";
import { subjects, classes as classesTable, classMembersTable } from "@/lib/db/schema";
import { eq, and, count } from "drizzle-orm";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SubjectClassesClient } from "./SubjectClassesClient";

export async function generateMetadata(
  { params }: { params: Promise<{ subjectId: string }> }
): Promise<Metadata> {
  const { subjectId } = await params;
  const subject = await db.query.subjects.findFirst({
    where: eq(subjects.id, subjectId),
    columns: { name: true },
  });
  return { title: subject?.name ?? "Asignatura" };
}

export default async function SubjectDetailPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");

  const { subjectId } = await params;

  const subject = await db.query.subjects.findFirst({
    where: and(eq(subjects.id, subjectId), eq(subjects.organizationId, user.organizationId)),
  });
  if (!subject) notFound();

  const subjectClasses = await db
    .select({
      id: classesTable.id,
      name: classesTable.name,
      coverPattern: classesTable.coverPattern,
      imageUrl: classesTable.imageUrl,
      createdAt: classesTable.createdAt,
      memberCount: count(classMembersTable.userId),
    })
    .from(classesTable)
    .leftJoin(classMembersTable, eq(classMembersTable.classId, classesTable.id))
    .where(eq(classesTable.subjectId, subjectId))
    .groupBy(classesTable.id)
    .orderBy(classesTable.name);

  const canCreate = user.role === "admin" || user.role === "teacher";

  return (
    <div style={{ padding: "32px 40px" }}>
      <div style={{ marginBottom: 32 }}>
        <Link href="/asignaturas" style={{ fontSize: 13, color: "var(--ink-500)", display: "inline-flex", alignItems: "center", gap: 4 }}>
          <ArrowLeft size={13} /> Asignaturas
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
          <div
            style={{
              width: 14, height: 14, borderRadius: "50%",
              background: /^#[0-9A-Fa-f]{6}$/.test(subject.color ?? "") ? subject.color! : "var(--brand-500)",
              flexShrink: 0,
            }}
          />
          <h1 className="h-page">{subject.name}</h1>
        </div>
        {subject.description && (
          <p className="text-muted" style={{ marginTop: 6, marginLeft: 26 }}>{subject.description}</p>
        )}
      </div>

      <SubjectClassesClient
        subjectId={subjectId}
        classes={subjectClasses.map(c => ({ ...c, coverPattern: c.coverPattern ?? 1 }))}
        canCreate={canCreate}
      />
    </div>
  );
}
