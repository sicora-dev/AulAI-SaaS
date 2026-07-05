import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable, conversations } from "@/lib/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { ChatClient } from "./ChatClient";

export async function generateMetadata(
  { params }: { params: Promise<{ classId: string }> }
): Promise<Metadata> {
  const { classId } = await params;
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    columns: { name: true },
  });
  return { title: cls ? `Chat — ${cls.name}` : "Chat" };
}

export default async function ChatPage({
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
    with: { subject: { columns: { id: true, name: true, organizationId: true } } },
  });
  if (!cls || cls.subject.organizationId !== user.organizationId) notFound();

  // Verify membership (any role can chat — teacher too for testing)
  const membership = await db.query.classMembers.findFirst({
    where: and(
      eq(classMembersTable.classId, classId),
      eq(classMembersTable.userId, user.id)
    ),
    columns: { role: true },
  });
  if (!membership) notFound();

  // Load conversation history for this user in this class
  const convHistory = await db.query.conversations.findMany({
    where: and(
      eq(conversations.classId, classId),
      eq(conversations.studentId, user.id)
    ),
    orderBy: [desc(conversations.createdAt)],
    columns: { id: true, title: true, createdAt: true },
  });

  return (
    <ChatClient
      classId={classId}
      className={cls.name}
      subjectName={cls.subject.name}
      userRole={user.role}
      initialConversations={convHistory.map(c => ({
        id: c.id,
        title: c.title,
        createdAt: c.createdAt.toISOString(),
      }))}
    />
  );
}
