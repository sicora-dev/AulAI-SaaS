import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { invitations, classes as classesTable, subjects, classMembersTable } from "@/lib/db/schema";
import { eq, and, gt, count } from "drizzle-orm";
import { z } from "zod";
import { randomBytes } from "crypto";

const schema = z.object({
  role: z.enum(["teacher", "student"]),
  maxUses: z.number().int().min(1).max(200).default(30),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

async function verifyClassAccess(classId: string, orgId: string) {
  const [row] = await db
    .select({
      id: classesTable.id,
      maxStudents: classesTable.maxStudents,
      organizationId: subjects.organizationId,
    })
    .from(classesTable)
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .where(eq(classesTable.id, classId))
    .limit(1);
  return row && row.organizationId === orgId ? row : null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Solo organización puede modificar clases" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const { role, maxUses, expiresInDays } = parsed.data;
  if (role === "student") {
    const [studentsCount] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.classId, classId), eq(classMembersTable.role, "student")));
    const remainingSeats = Math.max(0, cls.maxStudents - (studentsCount?.total ?? 0));
    if (remainingSeats <= 0) {
      return NextResponse.json({ error: "La clase ya alcanzó su límite de alumnos" }, { status: 409 });
    }
    if (maxUses > remainingSeats) {
      return NextResponse.json(
        { error: `Solo quedan ${remainingSeats} plazas disponibles en esta clase` },
        { status: 409 }
      );
    }
  }

  const code = randomBytes(4).toString("hex").toUpperCase();
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const [invite] = await db
    .insert(invitations)
    .values({
      organizationId: user.organizationId,
      classId,
      role,
      code,
      maxUses,
      expiresAt,
      createdBy: user.id,
    })
    .returning();

  return NextResponse.json(invite, { status: 201 });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Solo organización puede modificar clases" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const rows = await db.query.invitations.findMany({
    where: and(
      eq(invitations.classId, classId),
      gt(invitations.expiresAt, new Date())
    ),
    orderBy: (inv, { desc }) => [desc(inv.createdAt)],
  });

  return NextResponse.json(rows);
}
