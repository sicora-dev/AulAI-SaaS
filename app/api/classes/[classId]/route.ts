import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable, profiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const { classId } = await params;

  // Verify class belongs to org via subject
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: {
      subject: {
        columns: { id: true, name: true, organizationId: true, color: true },
      },
    },
  });

  if (!cls || cls.subject.organizationId !== user.organizationId) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  // Students may only view classes they belong to (prevent IDOR on member roster)
  if (user.role === "student") {
    const membership = await db.query.classMembers.findFirst({
      where: (cm, { and, eq: eq_ }) =>
        and(eq_(cm.classId, classId), eq_(cm.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    }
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

  return NextResponse.json({ ...cls, members });
}
