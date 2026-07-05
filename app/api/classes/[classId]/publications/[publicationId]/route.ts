import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { publicationClassAssignments, publications } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";

const updateSchema = z.object({
  title: z.string().min(3).max(180),
  body: z.string().min(3).max(8000),
  pinned: z.boolean(),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string; publicationId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId, publicationId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const assignment = await db.query.publicationClassAssignments.findFirst({
    where: and(
      eq(publicationClassAssignments.classId, classId),
      eq(publicationClassAssignments.publicationId, publicationId)
    ),
  });
  if (!assignment) return NextResponse.json({ error: "Publicación no encontrada" }, { status: 404 });

  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [updated] = await db
    .update(publications)
    .set({
      title: parsed.data.title,
      body: parsed.data.body,
      pinned: parsed.data.pinned,
    })
    .where(eq(publications.id, publicationId))
    .returning();

  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; publicationId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId, publicationId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const assignment = await db.query.publicationClassAssignments.findFirst({
    where: and(
      eq(publicationClassAssignments.classId, classId),
      eq(publicationClassAssignments.publicationId, publicationId)
    ),
  });
  if (!assignment) return NextResponse.json({ error: "Publicación no encontrada" }, { status: 404 });

  await db.delete(publications).where(eq(publications.id, publicationId));
  return NextResponse.json({ ok: true });
}
