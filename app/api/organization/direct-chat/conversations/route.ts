import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { directConversations, directMessages, profiles } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";

const createSchema = z.object({ targetUserId: z.string().uuid() });

export async function GET() {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const rows = await db
    .select({
      id: directConversations.id,
      userAId: directConversations.userAId,
      userBId: directConversations.userBId,
      updatedAt: directConversations.updatedAt,
      otherId: sql<string>`case when ${directConversations.userAId} = ${user.id} then ${directConversations.userBId} else ${directConversations.userAId} end`,
      lastMessage: sql<string | null>`(
        select dm.content from direct_messages dm
        where dm.conversation_id = ${directConversations.id}
        order by dm.created_at desc
        limit 1
      )`,
      lastMessageAt: sql<string | null>`(
        select dm.created_at::text from direct_messages dm
        where dm.conversation_id = ${directConversations.id}
        order by dm.created_at desc
        limit 1
      )`,
    })
    .from(directConversations)
    .where(
      and(
        eq(directConversations.organizationId, user.organizationId),
        or(eq(directConversations.userAId, user.id), eq(directConversations.userBId, user.id))
      )
    )
    .orderBy(desc(directConversations.updatedAt));

  const otherIds = [...new Set(rows.map((r) => r.otherId))];
  const peers = otherIds.length
    ? await db.query.profiles.findMany({
        where: inArray(profiles.id, otherIds),
        columns: { id: true, fullName: true, email: true, role: true },
      })
    : [];

  const byId = new Map(peers.map((p) => [p.id, p]));
  return NextResponse.json(
    rows.map((r) => ({
      id: r.id,
      updatedAt: r.updatedAt,
      lastMessage: r.lastMessage,
      lastMessageAt: r.lastMessageAt,
      peer: byId.get(r.otherId) ?? null,
    }))
  );
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user || !user.organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, body.targetUserId),
    columns: { id: true, organizationId: true, fullName: true, email: true, role: true },
  });
  if (!target || target.organizationId !== user.organizationId || target.id === user.id) {
    return NextResponse.json({ error: "Usuario no válido" }, { status: 404 });
  }

  const [a, b] = user.id < target.id ? [user.id, target.id] : [target.id, user.id];

  const existing = await db.query.directConversations.findFirst({
    where: and(
      eq(directConversations.organizationId, user.organizationId),
      eq(directConversations.userAId, a),
      eq(directConversations.userBId, b)
    ),
  });

  const conversation =
    existing ??
    (
      await db
        .insert(directConversations)
        .values({ organizationId: user.organizationId, userAId: a, userBId: b })
        .returning()
    )[0];

  return NextResponse.json({
    id: conversation.id,
    updatedAt: conversation.updatedAt,
    peer: { id: target.id, fullName: target.fullName, email: target.email, role: target.role },
  });
}
