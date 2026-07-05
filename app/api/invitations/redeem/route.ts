import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { invitations, profiles, classMembers, classes as classesTable } from "@/lib/db/schema";
import { eq, and, gt, count } from "drizzle-orm";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  code: z.string().min(4).max(20),
  fullName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const { code, fullName, email, password } = parsed.data;

  // Buscar invitación válida
  const invite = await db.query.invitations.findFirst({
    where: and(
      eq(invitations.code, code.toUpperCase()),
      gt(invitations.expiresAt, new Date()),
    ),
  });

  if (!invite) {
    return NextResponse.json({ error: "Código inválido o expirado" }, { status: 404 });
  }

  if (invite.useCount >= invite.maxUses) {
    return NextResponse.json({ error: "Este código ya no está disponible" }, { status: 410 });
  }

  if (invite.role === "student" && invite.classId) {
    const cls = await db.query.classes.findFirst({
      where: eq(classesTable.id, invite.classId),
      columns: { maxStudents: true },
    });
    if (cls) {
      const [studentsCount] = await db
        .select({ total: count(classMembers.id) })
        .from(classMembers)
        .where(and(eq(classMembers.classId, invite.classId), eq(classMembers.role, "student")));
      if ((studentsCount?.total ?? 0) >= cls.maxStudents) {
        return NextResponse.json({ error: "La clase ya alcanzó su límite de alumnos" }, { status: 409 });
      }
    }
  }

  // Verificar email no registrado
  const existing = await db.query.profiles.findFirst({ where: eq(profiles.email, email) });
  if (existing) {
    return NextResponse.json({ error: "El correo ya está registrado" }, { status: 409 });
  }

  // Crear usuario en Supabase Auth
  const adminClient = createSupabaseAdminClient();
  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (authError || !authData.user) {
    // Do not expose internal Supabase error details to the client (CWE-209)
    return NextResponse.json(
      { error: "Error al crear la cuenta. Inténtalo de nuevo." },
      { status: 500 }
    );
  }

  const supabaseUserId = authData.user.id;

  // Crear perfil con el ID de Supabase Auth
  const [profile] = await db.insert(profiles).values({
    id: supabaseUserId,
    email,
    fullName,
    organizationId: invite.organizationId,
    role: invite.role === "teacher" ? "teacher" : "student",
  }).returning();

  // Si la invitación tiene clase asignada, añadir como miembro
  if (invite.classId) {
    await db.insert(classMembers).values({
      classId: invite.classId,
      userId: profile.id,
      role: invite.role,
    }).onConflictDoNothing();
  }

  // Incrementar uso
  await db.update(invitations)
    .set({ useCount: invite.useCount + 1, usedAt: new Date(), usedBy: profile.id })
    .where(eq(invitations.id, invite.id));

  return NextResponse.json({ ok: true }, { status: 201 });
}
