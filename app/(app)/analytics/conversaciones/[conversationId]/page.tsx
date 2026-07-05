import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/supabase/server";
import { classMembersTable, classes as classesTable, conversations, messages, subjects } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Conversación" };

export default async function AnalyticsConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");
  if (user.role === "student") redirect("/dashboard");

  const { conversationId } = await params;

  const conv = await db.query.conversations.findFirst({
    where: eq(conversations.id, conversationId),
    with: {
      class: {
        columns: { id: true, name: true },
        with: { subject: { columns: { organizationId: true, name: true } } },
      },
      student: { columns: { id: true, fullName: true, email: true } },
    },
  });

  if (!conv || conv.class.subject.organizationId !== user.organizationId) notFound();

  if (user.role === "teacher") {
    const membership = await db.query.classMembers.findFirst({
      where: and(eq(classMembersTable.classId, conv.class.id), eq(classMembersTable.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) notFound();
  }

  const rows = await db.query.messages.findMany({
    where: eq(messages.conversationId, conversationId),
    orderBy: (m, { asc }) => [asc(m.createdAt)],
    columns: { id: true, role: true, content: true, createdAt: true },
  });

  return (
    <div style={{ padding: "32px 40px", width: "100%", boxSizing: "border-box" }}>
      <div style={{ marginBottom: 16, fontSize: 13, color: "var(--ink-500)", display: "flex", gap: 6, alignItems: "center" }}>
        <Link href="/analytics">Analítica</Link>
        <span>›</span>
        <span>Conversación completa</span>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h1 className="h-section" style={{ marginBottom: 8 }}>Conversación completa</h1>
        <div style={{ fontSize: 13, color: "var(--ink-600)" }}>
          {conv.student.fullName?.trim() || conv.student.email} · {conv.class.subject.name} · {conv.class.name}
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {rows.length === 0 ? (
            <p className="text-muted" style={{ fontSize: 13 }}>Sin mensajes.</p>
          ) : rows.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "80%",
                borderRadius: 12,
                padding: "10px 12px",
                background: m.role === "user" ? "var(--ink-900)" : "var(--surface-1)",
                color: m.role === "user" ? "white" : "var(--ink-900)",
                border: m.role === "user" ? "none" : "1px solid var(--line)",
              }}
            >
              <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 4 }}>
                {m.role === "user" ? "Alumno" : "Asistente"} · {new Date(m.createdAt).toLocaleString("es-ES")}
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{m.content}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
