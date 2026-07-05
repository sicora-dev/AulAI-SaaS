import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, documentClassAssignments, documents } from "@/lib/db/schema";
import { getBlobServiceClient } from "@/lib/azure/blob";
import { getDocumentsSearchClient } from "@/lib/azure/search";

async function verifyClassTeacherAccess(classId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true } } },
  });
  return cls && cls.subject.organizationId === orgId ? cls : null;
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ classId: string; documentId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { classId, documentId } = await params;
  const cls = await verifyClassTeacherAccess(classId, user.organizationId);
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const assignment = await db.query.documentClassAssignments.findFirst({
    where: and(
      eq(documentClassAssignments.classId, classId),
      eq(documentClassAssignments.documentId, documentId)
    ),
  });
  if (!assignment) {
    return NextResponse.json({ error: "Documento no asignado a esta clase" }, { status: 404 });
  }

  const doc = await db.query.documents.findFirst({
    where: and(eq(documents.id, documentId), eq(documents.organizationId, user.organizationId)),
  });
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

  // 1) Remove chunks from Azure AI Search (best effort)
  try {
    const search = getDocumentsSearchClient();
    const ids: { id: string }[] = [];
    const results = await search.search("*", {
      filter: `document_id eq '${documentId}'`,
      select: ["id"],
      top: 1000,
    });
    for await (const row of results.results) {
      const id = (row.document as { id?: string }).id;
      if (id) ids.push({ id });
    }
    if (ids.length > 0) {
      await search.deleteDocuments(ids as any);
    }
  } catch {
    // Non-blocking: DB/Blob cleanup should still proceed
  }

  // 2) Remove blob (best effort)
  try {
    const blobClient = getBlobServiceClient()
      .getContainerClient("documents")
      .getBlockBlobClient(doc.blobPath);
    await blobClient.deleteIfExists();
  } catch {
    // Non-blocking
  }

  // 3) Remove assignment + document row
  await db
    .delete(documentClassAssignments)
    .where(
      and(
        eq(documentClassAssignments.classId, classId),
        eq(documentClassAssignments.documentId, documentId)
      )
    );

  await db.delete(documents).where(eq(documents.id, documentId));

  return NextResponse.json({ ok: true });
}
