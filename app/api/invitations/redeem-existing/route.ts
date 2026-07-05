import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { invitations, profiles, classMembers } from "@/lib/db/schema";

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Código inválido" }, { status: 400 });

  const invite = await db.query.invitations.findFirst({
    where: and(eq(invitations.code, code), gt(invitations.expiresAt, new Date())),
  });
  if (!invite) return NextResponse.json({ error: "Código inválido o expirado" }, { status: 404 });
  if (invite.useCount >= invite.maxUses) {
    return NextResponse.json({ error: "Este código ya no está disponible" }, { status: 410 });
  }

  const profile = await db.query.profiles.findFirst({ where: eq(profiles.id, user.id) });
  if (!profile) return NextResponse.json({ error: "Perfil no encontrado" }, { status: 404 });

  if (profile.organizationId && profile.organizationId !== invite.organizationId) {
    return NextResponse.json(
      { error: "Tu cuenta ya pertenece a otra organización y no puede unirse a una distinta." },
      { status: 409 }
    );
  }

  const nextRole = invite.role === "teacher" ? "teacher" : profile.role;

  await db.update(profiles)
    .set({
      organizationId: invite.organizationId,
      role: nextRole,
    })
    .where(eq(profiles.id, profile.id));

  if (invite.classId) {
    await db.insert(classMembers).values({
      classId: invite.classId,
      userId: profile.id,
      role: invite.role,
    }).onConflictDoNothing();
  }

  await db.update(invitations)
    .set({ useCount: invite.useCount + 1, usedAt: new Date(), usedBy: profile.id })
    .where(eq(invitations.id, invite.id));

  return NextResponse.json({ ok: true }, { status: 200 });
}
