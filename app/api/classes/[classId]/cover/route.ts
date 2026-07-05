import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable } from "@/lib/db/schema";
import { canManageClass } from "@/lib/db/classAccess";
import { getOpenAIClient, CHAT_DEPLOYMENT, IMAGE_DEPLOYMENT } from "@/lib/azure/openai";
import { generateDownloadSasUrl, getBlobServiceClient } from "@/lib/azure/blob";

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const CONTAINER = "class-covers";

const aiSchema = z.object({
  mode: z.enum(["prompt", "subject_random", "remove"]),
  prompt: z.string().max(500).optional(),
  subjectName: z.string().max(120).optional(),
  className: z.string().max(120).optional(),
});

function extForMime(mime: string) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function normalizeStoredCoverPath(raw: string) {
  const value = raw.trim();
  if (!value) return value;
  if (!/^https?:\/\//i.test(value)) return value;
  const marker = `/${CONTAINER}/`;
  const idx = value.indexOf(marker);
  if (idx === -1) return value;
  return value.slice(idx + marker.length);
}

async function uploadCoverToBlob(orgId: string, classId: string, bytes: Buffer, mime: string) {
  const blobService = getBlobServiceClient();
  const container = blobService.getContainerClient(CONTAINER);
  await container.createIfNotExists();

  const blobPath = `${orgId}/${classId}/${randomUUID()}.${extForMime(mime)}`;
  const blob = container.getBlockBlobClient(blobPath);
  await blob.uploadData(bytes, {
    blobHTTPHeaders: { blobContentType: mime },
  });
  return blobPath;
}

async function generatePromptFromSubject(subjectName?: string, className?: string) {
  const safeSubject = (subjectName ?? "asignatura").trim() || "asignatura";
  const safeClass = (className ?? "clase").trim() || "clase";

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: CHAT_DEPLOYMENT,
      temperature: 0.9,
      max_tokens: 180,
      messages: [
        {
          role: "system",
          content:
            "Genera un único prompt visual para crear una portada educativa de clase. " +
            "Devuelve solo una línea en español, sin comillas.",
        },
        {
          role: "user",
          content:
            `Asignatura: ${safeSubject}. Clase: ${safeClass}. ` +
            "Estilo: moderno, limpio, sin texto ni logos, luz natural, composición horizontal.",
        },
      ],
    });

    const out = completion.choices[0]?.message?.content?.trim();
    if (out) return out;
  } catch {
    // fallback below
  }

  return `Portada educativa horizontal para ${safeSubject}, atmósfera académica, color equilibrado, sin texto ni logos, estilo moderno y limpio.`;
}

async function generateImageBuffer(prompt: string): Promise<{ bytes: Buffer; mime: string }> {
  const client = getOpenAIClient();
  const image = await client.images.generate({
    model: IMAGE_DEPLOYMENT,
    prompt,
    size: "1536x1024",
  });

  const item = image.data?.[0] as { b64_json?: string; url?: string } | undefined;
  if (item?.b64_json) {
    return { bytes: Buffer.from(item.b64_json, "base64"), mime: "image/png" };
  }

  if (item?.url) {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error("No se pudo descargar la imagen generada");
    const arrayBuffer = await res.arrayBuffer();
    const mime = res.headers.get("content-type") ?? "image/png";
    return { bytes: Buffer.from(arrayBuffer), mime };
  }

  throw new Error("La generación de imagen no devolvió contenido");
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const { classId } = await params;
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    columns: { imageUrl: true },
    with: { subject: { columns: { organizationId: true } } },
  });
  if (!cls || cls.subject.organizationId !== user.organizationId) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  if (!cls.imageUrl) return NextResponse.json({ error: "Sin portada" }, { status: 404 });

  if (user.role === "student") {
    const membership = await db.query.classMembers.findFirst({
      where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, user.id)),
      columns: { classId: true },
    });
    if (!membership) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  }

  const blobPath = normalizeStoredCoverPath(cls.imageUrl);
  if (!blobPath || /^https?:\/\//i.test(blobPath)) {
    return NextResponse.json({ error: "Portada inválida" }, { status: 422 });
  }
  const url = await generateDownloadSasUrl(CONTAINER, blobPath);
  return NextResponse.redirect(url);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId || user.role === "student") {
    return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
  }

  const { classId } = await params;
  const allowed = await canManageClass(user, classId);
  if (!allowed) return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData().catch(() => null);
    if (!formData) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Se requiere una imagen" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Imagen demasiado grande (máx. 4 MB)" }, { status: 413 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Formato no soportado (PNG, JPG, WEBP)" }, { status: 415 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const imageUrl = await uploadCoverToBlob(user.organizationId, classId, buffer, file.type);

    const [updated] = await db
      .update(classesTable)
      .set({ imageUrl, coverPattern: 1 })
      .where(eq(classesTable.id, classId))
      .returning({ imageUrl: classesTable.imageUrl, coverPattern: classesTable.coverPattern });

    return NextResponse.json(updated);
  }

  const body = await req.json().catch(() => null);
  const parsed = aiSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  if (parsed.data.mode === "remove") {
    const [updated] = await db
      .update(classesTable)
      .set({ imageUrl: null })
      .where(eq(classesTable.id, classId))
      .returning({ imageUrl: classesTable.imageUrl, coverPattern: classesTable.coverPattern });

    return NextResponse.json(updated);
  }

  try {
    const prompt = parsed.data.mode === "prompt"
      ? parsed.data.prompt?.trim()
      : await generatePromptFromSubject(parsed.data.subjectName, parsed.data.className);

    if (!prompt || prompt.length < 3) {
      return NextResponse.json({ error: "Prompt inválido" }, { status: 400 });
    }

    const generated = await generateImageBuffer(prompt);
    const imageUrl = await uploadCoverToBlob(
      user.organizationId,
      classId,
      generated.bytes,
      generated.mime
    );
    const [updated] = await db
      .update(classesTable)
      .set({ imageUrl, coverPattern: 1 })
      .where(eq(classesTable.id, classId))
      .returning({ imageUrl: classesTable.imageUrl, coverPattern: classesTable.coverPattern });

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "No se pudo generar la imagen" }, { status: 502 });
  }
}
