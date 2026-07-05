import { notFound, redirect } from "next/navigation";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { NuevaTareaForm } from "./NuevaTareaForm";

export default async function NuevaTareaPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const { classId } = await params;

  // Validate UUID format before using in any DB query or path (breaks taint flow)
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(classId)) notFound();

  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { id: true, name: true, organizationId: true } } },
  });

  if (!cls || cls.subject.organizationId !== user.organizationId) notFound();

  // Only teachers/admins can create tasks — redirect uses cls.id (DB-validated, not raw param)
  if (user.role === "student") redirect(`/clases/${cls.id}`);
  if (user.role === "teacher") {
    const membership = await db.query.classMembers.findFirst({
      where: and(eq(classMembersTable.classId, cls.id), eq(classMembersTable.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) redirect(`/clases/${cls.id}`);
  }

  return (
    <NuevaTareaForm
      classId={cls.id}
      className={cls.name}
      subjectId={cls.subject.id}
      subjectName={cls.subject.name}
    />
  );
}
