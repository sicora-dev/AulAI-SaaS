import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { directConversations, directMessages, profiles } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";

const postSchema = z.object({ content: z.string().trim().min(1).max(2000) });

async function getConversationForUser(conversationId: string, userId: string, organizationId: string) {
  return db.query.directConversations.findFirst({
    where: and(
      eq(directConversations.id, conversationId),
      eq(directConversations.organizationId, organizationId),
      or(eq(directConversations.userAId, userId), eq(directConversations.userBId, userId))
    ),
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { conversationId } = await params;
  const conv = await getConversationForUser(conversationId, user.id, user.organizationId);
  if (!conv) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const rows = await db
    .select({
      id: directMessages.id,
      senderId: directMessages.senderId,
      content: directMessages.content,
      createdAt: directMessages.createdAt,
      senderName: profiles.fullName,
      senderEmail: profiles.email,
      senderRole: profiles.role,
    })
    .from(directMessages)
    .innerJoin(profiles, eq(profiles.id, directMessages.senderId))
    .where(eq(directMessages.conversationId, conversationId))
    .orderBy(asc(directMessages.createdAt));

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { conversationId } = await params;
  const conv = await getConversationForUser(conversationId, user.id, user.organizationId);
  if (!conv) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  let payload: z.infer<typeof postSchema>;
  try {
    payload = postSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Mensaje inválido" }, { status: 400 });
  }

  const [created] = await db
    .insert(directMessages)
    .values({
      conversationId,
      organizationId: user.organizationId,
      senderId: user.id,
      content: payload.content,
    })
    .returning({
      id: directMessages.id,
      senderId: directMessages.senderId,
      content: directMessages.content,
      createdAt: directMessages.createdAt,
    });

  await db
    .update(directConversations)
    .set({ updatedAt: new Date() })
    .where(eq(directConversations.id, conversationId));

  return NextResponse.json(
    {
      ...created,
      senderName: user.fullName ?? user.email,
      senderEmail: user.email,
      senderRole: user.role,
    },
    { status: 201 }
  );
}
