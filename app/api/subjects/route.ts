import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { subjects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const rows = await db
    .select({
      id: subjects.id,
      name: subjects.name,
      description: subjects.description,
      color: subjects.color,
      createdAt: subjects.createdAt,
    })
    .from(subjects)
    .where(eq(subjects.organizationId, user.organizationId))
    .orderBy(subjects.name);

  return NextResponse.json(rows);
}

// Strict hex color validation prevents CSS injection via style attribute
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const createSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  color: z.string().regex(HEX_COLOR_RE, "Color must be a valid hex (#RRGGBB)").optional(),
});

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Solo organización puede modificar asignaturas" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const [subject] = await db
    .insert(subjects)
    .values({
      organizationId: user.organizationId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      color: parsed.data.color ?? null,
      createdBy: user.id,
    })
    .returning();

  return NextResponse.json(subject, { status: 201 });
}
