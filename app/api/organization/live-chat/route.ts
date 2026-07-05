import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { organizationChatMessages, profiles } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";

const postSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export async function GET(_req: NextRequest) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const rows = await db
    .select({
      id: organizationChatMessages.id,
      organizationId: organizationChatMessages.organizationId,
      senderId: organizationChatMessages.senderId,
      content: organizationChatMessages.content,
      createdAt: organizationChatMessages.createdAt,
      senderName: profiles.fullName,
      senderEmail: profiles.email,
      senderRole: profiles.role,
    })
    .from(organizationChatMessages)
    .innerJoin(profiles, eq(profiles.id, organizationChatMessages.senderId))
    .where(eq(organizationChatMessages.organizationId, user.organizationId))
    .orderBy(asc(organizationChatMessages.createdAt));

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let payload: z.infer<typeof postSchema>;
  try {
    payload = postSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Mensaje inválido" }, { status: 400 });
  }

  const [created] = await db
    .insert(organizationChatMessages)
    .values({
      organizationId: user.organizationId,
      senderId: user.id,
      content: payload.content,
    })
    .returning({
      id: organizationChatMessages.id,
      organizationId: organizationChatMessages.organizationId,
      senderId: organizationChatMessages.senderId,
      content: organizationChatMessages.content,
      createdAt: organizationChatMessages.createdAt,
    });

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
