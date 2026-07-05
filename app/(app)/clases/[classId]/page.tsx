import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/db";
import {
  classes as classesTable,
  classMembersTable,
  profiles,
  invitations,
  documents,
  documentClassAssignments,
} from "@/lib/db/schema";
import { eq, and, gt } from "drizzle-orm";
import { ClassDetailClient } from "./ClassDetailClient";
import { canManageClass } from "@/lib/db/classAccess";

export async function generateMetadata(
  { params }: { params: Promise<{ classId: string }> }
): Promise<Metadata> {
  const { classId } = await params;
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    columns: { name: true },
  });
  return { title: cls?.name ?? "Clase" };
}

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");

  const { classId } = await params;

  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: {
      subject: { columns: { id: true, name: true, organizationId: true } },
    },
  });

  if (!cls || cls.subject.organizationId !== user.organizationId) notFound();

  // Students: verify membership before showing anything
  if (user.role === "student") {
    const membership = await db.query.classMembers.findFirst({
      where: (cm, { and: a, eq: e }) =>
        a(e(cm.classId, classId), e(cm.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) notFound();
  }

  const members = await db
    .select({
      id: profiles.id,
      fullName: profiles.fullName,
      email: profiles.email,
      avatarUrl: profiles.avatarUrl,
      role: classMembersTable.role,
    })
    .from(classMembersTable)
    .innerJoin(profiles, eq(classMembersTable.userId, profiles.id))
    .where(eq(classMembersTable.classId, classId))
    .orderBy(classMembersTable.role, profiles.fullName);

  const teacherMembership = user.role === "teacher"
    ? await db.query.classMembers.findFirst({
        where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, user.id)),
        columns: { classId: true },
      })
    : null;

  const activeInvites = user.role !== "student"
    ? await db.query.invitations.findMany({
        where: and(eq(invitations.classId, classId), gt(invitations.expiresAt, new Date())),
        orderBy: (inv, { desc }) => [desc(inv.createdAt)],
      })
    : [];

  const docs = await db
    .select({
      id: documents.id,
      title: documents.title,
      fileType: documents.fileType,
      processingStatus: documents.processingStatus,
      chunksCount: documents.chunksCount,
      errorMessage: documents.errorMessage,
      createdAt: documents.createdAt,
      uploaderName: profiles.fullName,
      uploaderEmail: profiles.email,
    })
    .from(documentClassAssignments)
    .innerJoin(documents, eq(documentClassAssignments.documentId, documents.id))
    .leftJoin(profiles, eq(documents.uploadedBy, profiles.id))
    .where(eq(documentClassAssignments.classId, classId))
    .orderBy(documents.createdAt);

  const canConfigureClass = await canManageClass(user, classId);
  const canPublishContent = user.role === "admin" || (user.role === "teacher" && !!teacherMembership);

  return (
    <ClassDetailClient
      cls={{
        id: cls.id,
        name: cls.name,
        coverPattern: cls.coverPattern ?? 1,
        imageUrl: cls.imageUrl ?? null,
        maxStudents: cls.maxStudents,
        subject: { id: cls.subject.id, name: cls.subject.name },
      }}
      members={members.map(m => ({
        ...m,
        fullName: m.fullName ?? null,
        avatarUrl: m.avatarUrl ?? null,
      }))}
      activeInvites={activeInvites.map(inv => ({
        id: inv.id,
        code: inv.code,
        role: inv.role,
        maxUses: inv.maxUses,
        useCount: inv.useCount,
        expiresAt: inv.expiresAt.toISOString(),
      }))}
      initialDocs={docs.map(d => ({
        id: d.id,
        title: d.title,
        fileType: d.fileType,
        processingStatus: d.processingStatus as "pending" | "processing" | "ready" | "error",
        chunksCount: d.chunksCount ?? null,
        errorMessage: d.errorMessage ?? null,
        createdAt: d.createdAt.toISOString(),
        uploaderName: d.uploaderName ?? null,
        uploaderEmail: d.uploaderEmail ?? null,
      }))}
      canManage={canConfigureClass}
      canPublishContent={canPublishContent}
      currentUserId={user.id}
      userRole={user.role}
    />
  );
}
