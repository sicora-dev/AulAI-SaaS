import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { invitations } from "@/lib/db/schema";

const schema = z.object({
  role: z.enum(["teacher", "student"]),
  maxUses: z.number().int().min(1).max(500).default(50),
  expiresInDays: z.number().int().min(1).max(90).default(30),
});

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const rows = await db.query.invitations.findMany({
    where: and(
      eq(invitations.organizationId, user.organizationId),
      isNull(invitations.classId),
      gt(invitations.expiresAt, new Date())
    ),
    orderBy: (inv, { desc }) => [desc(inv.createdAt)],
  });

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const code = randomBytes(4).toString("hex").toUpperCase();
  const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000);

  const [invite] = await db
    .insert(invitations)
    .values({
      organizationId: user.organizationId,
      role: parsed.data.role,
      code,
      maxUses: parsed.data.maxUses,
      expiresAt,
      createdBy: user.id,
      classId: null,
    })
    .returning();

  return NextResponse.json(invite, { status: 201 });
}
