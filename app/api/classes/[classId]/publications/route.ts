import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { publicationClassAssignments, publications, profiles, classMembersTable, notifications } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";

const schema = z.object({
  title: z.string().min(3).max(180),
  body: z.string().min(3).max(8000),
  pinned: z.boolean().default(false),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { classId } = await params;

  const rows = await db
    .select({
      id: publications.id,
      title: publications.title,
      body: publications.body,
      pinned: publications.pinned,
      createdAt: publications.createdAt,
      authorName: profiles.fullName,
      authorEmail: profiles.email,
    })
    .from(publicationClassAssignments)
    .innerJoin(publications, eq(publicationClassAssignments.publicationId, publications.id))
    .innerJoin(profiles, eq(publications.createdBy, profiles.id))
    .where(eq(publicationClassAssignments.classId, classId))
    .orderBy(desc(publications.pinned), desc(publications.createdAt));

  return NextResponse.json(rows);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { classId } = await params;

  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [publication] = await db.insert(publications).values({
    createdBy: user.id,
    title: parsed.data.title,
    body: parsed.data.body,
    pinned: parsed.data.pinned,
  }).returning();

  await db.insert(publicationClassAssignments).values({
    publicationId: publication.id,
    classId,
  }).onConflictDoNothing();
  const recipients = await db
    .select({ userId: classMembersTable.userId })
    .from(classMembersTable)
    .where(eq(classMembersTable.classId, classId));
  const uniqueIds = [...new Set(recipients.map((r) => r.userId).filter((id) => id !== user.id))];
  if (uniqueIds.length > 0) {
    await db.insert(notifications).values(
      uniqueIds.map((userId) => ({
        userId,
        title: `Nueva publicación: ${publication.title}`,
        body: "Hay una nueva comunicación en tu clase.",
        link: `/clases/${classId}`,
      }))
    );
  }

  return NextResponse.json(publication, { status: 201 });
}
