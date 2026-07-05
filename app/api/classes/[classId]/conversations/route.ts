import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  conversations,
  classes as classesTable,
  classMembersTable,
} from "@/lib/db/schema";
import { eq, and, desc } from "drizzle-orm";

async function verifyClassMembership(classId: string, userId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  if (!cls || cls.subject.organizationId !== orgId) return null;

  const membership = await db.query.classMembers.findFirst({
    where: and(
      eq(classMembersTable.classId, classId),
      eq(classMembersTable.userId, userId)
    ),
  });
  return membership ? cls : null;
}

// GET /api/classes/[classId]/conversations — list conversations for current user
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId } = await params;
  const cls = await verifyClassMembership(classId, user.id, user.organizationId ?? "");
  if (!cls) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const convs = await db.query.conversations.findMany({
    where: and(
      eq(conversations.classId, classId),
      eq(conversations.studentId, user.id)
    ),
    orderBy: [desc(conversations.createdAt)],
    columns: { id: true, title: true, createdAt: true },
  });

  return NextResponse.json(convs);
}

// POST /api/classes/[classId]/conversations — create a new conversation
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId } = await params;
  const cls = await verifyClassMembership(classId, user.id, user.organizationId ?? "");
  if (!cls) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const [conv] = await db
    .insert(conversations)
    .values({
      studentId: user.id,
      classId,
      title: "Nueva conversación",
    })
    .returning();

  return NextResponse.json(conv, { status: 201 });
}
