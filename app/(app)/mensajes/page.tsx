import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { directConversations, profiles } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";
import { MensajesClient } from "./MensajesClient";

export const metadata: Metadata = { title: "Mensajes" };

export default async function MensajesPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");

  const conversations = await db
    .select({
      id: directConversations.id,
      userAId: directConversations.userAId,
      userBId: directConversations.userBId,
      updatedAt: directConversations.updatedAt,
    })
    .from(directConversations)
    .where(
      and(
        eq(directConversations.organizationId, user.organizationId),
        or(eq(directConversations.userAId, user.id), eq(directConversations.userBId, user.id))
      )
    );

  const peerIds = [...new Set(conversations.map((c) => (c.userAId === user.id ? c.userBId : c.userAId)))];
  const peerRows = peerIds.length
    ? await db.query.profiles.findMany({
        where: inArray(profiles.id, peerIds),
        columns: { id: true, fullName: true, email: true, role: true },
      })
    : [];

  return (
    <MensajesClient
      currentUserId={user.id}
      currentOrgId={user.organizationId}
      initialPeers={peerRows}
      initialConversations={conversations.map((c) => ({
        id: c.id,
        userAId: c.userAId,
        userBId: c.userBId,
        updatedAt: c.updatedAt.toISOString(),
      }))}
    />
  );
}
