import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { conversations, messages } from "@/lib/db/schema";
import { eq, and, asc } from "drizzle-orm";

// GET /api/classes/[classId]/conversations/[conversationId] — load messages
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; conversationId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { conversationId } = await params;

  // Ownership check — conversation must belong to current user
  const conv = await db.query.conversations.findFirst({
    where: and(
      eq(conversations.id, conversationId),
      eq(conversations.studentId, user.id)
    ),
    columns: { id: true, classId: true, title: true },
  });
  if (!conv) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const msgs = await db.query.messages.findMany({
    where: eq(messages.conversationId, conversationId),
    orderBy: [asc(messages.createdAt)],
    columns: { id: true, role: true, content: true, citedChunkIds: true, createdAt: true },
  });

  return NextResponse.json({ conversation: conv, messages: msgs });
}
