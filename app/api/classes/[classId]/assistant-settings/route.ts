import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { classes as classesTable, classAiSettings } from "@/lib/db/schema";
import { getAuthUser } from "@/lib/supabase/server";
import {
  coerceAssistantSettings,
  DEFAULT_ASSISTANT_SETTINGS,
} from "@/lib/ai/assistantConfig";

async function verifyClassTeacherAccess(classId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  return cls && cls.subject.organizationId === orgId ? cls : null;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassTeacherAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  try {
    const row = await db.query.classAiSettings.findFirst({
      where: eq(classAiSettings.classId, classId),
    });
    return NextResponse.json({
      settings: coerceAssistantSettings(row?.config ?? DEFAULT_ASSISTANT_SETTINGS),
    });
  } catch {
    // Table may not exist yet in some deployments
    return NextResponse.json({ settings: DEFAULT_ASSISTANT_SETTINGS });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassTeacherAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const settings = coerceAssistantSettings(body?.settings);

  try {
    await db
      .insert(classAiSettings)
      .values({
        classId,
        config: settings,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: classAiSettings.classId,
        set: { config: settings, updatedAt: new Date() },
      });
  } catch {
    return NextResponse.json(
      { error: "No se pudo guardar. Verifica migración de class_ai_settings." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, settings });
}

