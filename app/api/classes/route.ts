import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, subjects } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const createSchema = z.object({
  subjectId: z.string().uuid(),
  name: z.string().min(2).max(100),
  coverPattern: z.number().int().min(1).max(4).default(1),
});

function currentAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return month >= 9 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Solo organización puede crear/modificar clases" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  // Verify subject belongs to this org
  const subject = await db.query.subjects.findFirst({
    where: and(
      eq(subjects.id, parsed.data.subjectId),
      eq(subjects.organizationId, user.organizationId)
    ),
  });
  if (!subject) return NextResponse.json({ error: "Asignatura no encontrada" }, { status: 404 });

  const [cls] = await db
    .insert(classesTable)
    .values({
      subjectId: parsed.data.subjectId,
      name: parsed.data.name,
      academicYear: currentAcademicYear(),
      coverPattern: parsed.data.coverPattern,
    })
    .returning();

  return NextResponse.json(cls, { status: 201 });
}
