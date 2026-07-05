import { db } from "@/lib/db";
import { documents, documentClassAssignments } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getBlobServiceClient } from "@/lib/azure/blob";
import { getOpenAIClient, EMBEDDING_DEPLOYMENT } from "@/lib/azure/openai";
import { getDocumentsSearchClient } from "@/lib/azure/search";

const CHUNK_TOKENS = 512;
const OVERLAP_TOKENS = 64;
const EMBED_BATCH = 16;
const SEARCH_BATCH = 100;

function chunkText(text: string): string[] {
  const AVG_TOKENS_PER_WORD = 1.3;
  const wordsPerChunk = Math.floor(CHUNK_TOKENS / AVG_TOKENS_PER_WORD);
  const overlapWords = Math.floor(OVERLAP_TOKENS / AVG_TOKENS_PER_WORD);
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let start = 0;

  while (start < words.length) {
    const end = Math.min(start + wordsPerChunk, words.length);
    chunks.push(words.slice(start, end).join(" "));
    if (end >= words.length) break;
    start = end - overlapWords;
  }

  return chunks;
}

async function extractText(buffer: Buffer, ext: string): Promise<string> {
  if (ext === "pdf") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfParse = require("pdf-parse");
    const data = await pdfParse(buffer);
    return data.text as string;
  }
  if (ext === "docx") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mammoth = require("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return result.value as string;
  }
  return buffer.toString("utf-8");
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const openai = getOpenAIClient();
  const response = await openai.embeddings.create({
    model: EMBEDDING_DEPLOYMENT,
    input: texts,
    dimensions: 3072,
  });
  return response.data.map((d) => d.embedding);
}

export async function processDocumentNow(documentId: string) {
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, documentId),
  });
  if (!doc) throw new Error("Documento no encontrado");

  const assignment = await db.query.documentClassAssignments.findFirst({
    where: eq(documentClassAssignments.documentId, documentId),
  });
  if (!assignment) throw new Error("Documento sin clase asignada");

  await db
    .update(documents)
    .set({ processingStatus: "processing", errorMessage: null })
    .where(eq(documents.id, documentId));

  try {
    const blobClient = getBlobServiceClient()
      .getContainerClient("documents")
      .getBlockBlobClient(doc.blobPath);
    const download = await blobClient.download();
    const chunks: Buffer[] = [];
    for await (const piece of download.readableStreamBody ?? []) {
      chunks.push(Buffer.isBuffer(piece) ? piece : Buffer.from(piece));
    }
    const raw = Buffer.concat(chunks);

    const ext = doc.fileType.toLowerCase();
    const text = await extractText(raw, ext);
    if (!text.trim()) throw new Error("No se pudo extraer texto del documento");

    const textChunks = chunkText(text);
    const vectors: number[][] = [];
    for (let i = 0; i < textChunks.length; i += EMBED_BATCH) {
      const batch = textChunks.slice(i, i + EMBED_BATCH);
      vectors.push(...(await embedBatch(batch)));
    }

    const searchClient = getDocumentsSearchClient();
    const payload = textChunks.map((content, idx) => ({
      id: `${doc.id}_${idx}`,
      document_id: doc.id,
      organization_id: doc.organizationId,
      class_ids: [assignment.classId],
      chunk_index: idx,
      content,
      content_vector: vectors[idx],
      page: undefined,
      section_title: undefined,
    }));

    for (let i = 0; i < payload.length; i += SEARCH_BATCH) {
      await searchClient.mergeOrUploadDocuments(payload.slice(i, i + SEARCH_BATCH));
    }

    await db
      .update(documents)
      .set({ processingStatus: "ready", chunksCount: textChunks.length, errorMessage: null })
      .where(eq(documents.id, documentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(documents)
      .set({ processingStatus: "error", errorMessage: message.slice(0, 500) })
      .where(eq(documents.id, documentId));
    throw error;
  }
}
