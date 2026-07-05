import { SearchClient, AzureKeyCredential, SearchIndexClient } from "@azure/search-documents";
import { azureConfigSync } from "./config";

const credential = () => new AzureKeyCredential(azureConfigSync.search.apiKey);

// ─── Document chunks client ──────────────────────────────────────────────────
let _docsClient: SearchClient<DocumentChunk> | null = null;

export interface DocumentChunk {
  id: string;
  document_id: string;
  organization_id: string;
  class_ids: string[];
  chunk_index: number;
  content: string;
  content_vector?: number[];
  page?: number;
  section_title?: string;
}

export function getDocumentsSearchClient(): SearchClient<DocumentChunk> {
  if (_docsClient) return _docsClient;
  _docsClient = new SearchClient<DocumentChunk>(
    azureConfigSync.search.endpoint,
    azureConfigSync.search.indexDocuments,
    credential()
  );
  return _docsClient;
}

// ─── Student questions client ─────────────────────────────────────────────────
let _questionsClient: SearchClient<StudentQuestion> | null = null;

export interface StudentQuestion {
  id: string;
  message_id: string;
  class_id: string;
  student_id: string;
  content: string;
  content_vector?: number[];
  created_at: string;
}

export function getQuestionsSearchClient(): SearchClient<StudentQuestion> {
  if (_questionsClient) return _questionsClient;
  _questionsClient = new SearchClient<StudentQuestion>(
    azureConfigSync.search.endpoint,
    azureConfigSync.search.indexQuestions,
    credential()
  );
  return _questionsClient;
}

/**
 * REGLA CRÍTICA DE AISLAMIENTO:
 * Esta función es la ÚNICA forma permitida de buscar en el índice de documentos.
 * Siempre filtra por classId — NUNCA exponer el cliente de Search directamente.
 *
 * Lanza error si classId está vacío (fail-safe).
 */
export async function searchInClass(
  classId: string,
  query: string,
  queryVector: number[],
  topK = 6
): Promise<Partial<DocumentChunk>[]> {
  if (!classId) {
    throw new Error("[AulAI] searchInClass: classId es requerido — aislamiento obligatorio");
  }

  const client = getDocumentsSearchClient();

  const results = await client.search(query, {
    filter: `class_ids/any(c: c eq '${classId}')`,
    vectorSearchOptions: {
      queries: [
        {
          kind: "vector",
          vector: queryVector,
          kNearestNeighborsCount: topK,
          fields: ["content_vector"],
        },
      ],
    },
    queryType: "semantic",
    semanticSearchOptions: {
      configurationName: "aulai-semantic-config",
    },
    top: topK,
    select: ["id", "document_id", "content", "page", "section_title", "class_ids"],
  });

  const chunks: Partial<DocumentChunk>[] = [];
  for await (const result of results.results) {
    chunks.push(result.document as Partial<DocumentChunk>);
  }
  return chunks;
}

export function getIndexClient(): SearchIndexClient {
  return new SearchIndexClient(azureConfigSync.search.endpoint, credential());
}
