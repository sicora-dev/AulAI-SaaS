import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { getBlobServiceClient } from "@/lib/azure/blob";

const updateSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(120),
});

const MAX_AVATAR_SIZE = 3 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const AVATAR_CONTAINER = "profile-avatars";

function extForMime(mime: string) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function splitName(fullName: string | null | undefined) {
  const raw = (fullName ?? "").trim();
  if (!raw) return { firstName: "", lastName: "" };
  const parts = raw.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

async function uploadAvatar(orgId: string, userId: string, bytes: Buffer, mime: string) {
  const blobService = getBlobServiceClient();
  const container = blobService.getContainerClient(AVATAR_CONTAINER);
  await container.createIfNotExists();

  const blobPath = `${orgId}/${userId}/${randomUUID()}.${extForMime(mime)}`;
  const blob = container.getBlockBlobClient(blobPath);
  await blob.uploadData(bytes, {
    blobHTTPHeaders: { blobContentType: mime },
  });
  return blob.url;
}

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id),
    columns: { id: true, email: true, fullName: true, avatarUrl: true, role: true },
  });

  if (!profile) return NextResponse.json({ error: "Perfil no encontrado" }, { status: 404 });

  const names = splitName(profile.fullName);
  return NextResponse.json({
    id: profile.id,
    email: profile.email,
    role: profile.role,
    fullName: profile.fullName,
    firstName: names.firstName,
    lastName: names.lastName,
    avatarUrl: profile.avatarUrl,
  });
}

export async function PUT(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

    const form = await req.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

    const file = form.get("avatar");
    if (!(file instanceof File)) return NextResponse.json({ error: "Se requiere imagen" }, { status: 400 });
    if (file.size > MAX_AVATAR_SIZE) return NextResponse.json({ error: "Imagen demasiado grande (máx. 3MB)" }, { status: 413 });
    if (!AVATAR_TYPES.has(file.type)) return NextResponse.json({ error: "Formato no soportado (PNG, JPG, WEBP)" }, { status: 415 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const avatarUrl = await uploadAvatar(user.organizationId, user.id, bytes, file.type);

    const [updated] = await db
      .update(profiles)
      .set({ avatarUrl })
      .where(eq(profiles.id, user.id))
      .returning({ avatarUrl: profiles.avatarUrl });

    return NextResponse.json(updated);
  }

  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const fullName = `${parsed.data.firstName} ${parsed.data.lastName}`.trim();

  const [updated] = await db
    .update(profiles)
    .set({ fullName })
    .where(eq(profiles.id, user.id))
    .returning({ fullName: profiles.fullName, avatarUrl: profiles.avatarUrl });

  return NextResponse.json(updated);
}
