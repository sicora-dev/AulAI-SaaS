import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  documents,
  documentClassAssignments,
  classes as classesTable,
  profiles,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getBlobServiceClient } from "@/lib/azure/blob";
import { processDocumentNow } from "@/lib/indexing/processDocument";
import { randomUUID } from "crypto";
import { extname } from "path";

const ALLOWED_TYPES = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
} as const;

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

type FileType = "pdf" | "docx" | "txt" | "md";

async function verifyClassTeacherAccess(classId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  return cls && cls.subject.organizationId === orgId ? cls : null;
}

// GET — list documents for a class
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassTeacherAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      fileType: documents.fileType,
      processingStatus: documents.processingStatus,
      chunksCount: documents.chunksCount,
      errorMessage: documents.errorMessage,
      createdAt: documents.createdAt,
      uploaderName: profiles.fullName,
      uploaderEmail: profiles.email,
    })
    .from(documentClassAssignments)
    .innerJoin(documents, eq(documentClassAssignments.documentId, documents.id))
    .leftJoin(profiles, eq(documents.uploadedBy, profiles.id))
    .where(eq(documentClassAssignments.classId, classId))
    .orderBy(documents.createdAt);

  return NextResponse.json(rows);
}

// POST — upload a document and assign to class
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId } = await params;
  const cls = await verifyClassTeacherAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Se requiere un archivo" }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Archivo demasiado grande (máx. 50 MB)" }, { status: 413 });
  }

  const fileType = ALLOWED_TYPES[file.type as keyof typeof ALLOWED_TYPES];
  if (!fileType) {
    return NextResponse.json(
      { error: "Tipo de archivo no permitido. Usa PDF, DOCX, TXT o MD." },
      { status: 415 }
    );
  }

  // Sanitize filename — strip path components and non-ASCII
  const originalName = file.name.replace(/[^a-zA-Z0-9._\-\s]/g, "_").trim();
  const title = originalName.replace(/\.[^/.]+$/, "") || "Documento sin título";

  // Build blob path: org/class/uuid.ext
  const fileId = randomUUID();
  const ext = extname(originalName) || `.${fileType}`;
  const blobPath = `${user.organizationId}/${classId}/${fileId}${ext}`;

  // Upload to Azure Blob Storage
  const blobServiceClient = getBlobServiceClient();
  const containerClient = blobServiceClient.getContainerClient("documents");
  await containerClient.createIfNotExists();

  const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
  const arrayBuffer = await file.arrayBuffer();
  await blockBlobClient.uploadData(Buffer.from(arrayBuffer), {
    blobHTTPHeaders: { blobContentType: file.type },
  });

  // Create document record + assign to class
  const [doc] = await db
    .insert(documents)
    .values({
      organizationId: user.organizationId,
      uploadedBy: user.id,
      title,
      blobPath,
      fileType: fileType as FileType,
      processingStatus: "pending",
    })
    .returning();

  await db.insert(documentClassAssignments).values({
    documentId: doc.id,
    classId,
  });

  // Trigger indexing inline (no Azure Function dependency)
  try {
    await processDocumentNow(doc.id);
  } catch {
    // Status is already set to "error" by processDocumentNow
  }

  return NextResponse.json(
    {
      id: doc.id,
      title: doc.title,
      fileType: doc.fileType,
      processingStatus: doc.processingStatus,
      blobPath: doc.blobPath,
    },
    { status: 201 }
  );
}
