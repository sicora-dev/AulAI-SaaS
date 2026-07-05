/**
 * AulAI — Bootstrap de índices Azure AI Search
 *
 * Crea (o actualiza) los dos índices si no existen.
 * Idempotente: se puede ejecutar múltiples veces de forma segura.
 *
 * Uso: npm run bootstrap
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import {
  SearchIndexClient,
  AzureKeyCredential,
  type SearchIndex,
} from "@azure/search-documents";

const endpoint = process.env.AZURE_SEARCH_ENDPOINT!;
const apiKey = process.env.AZURE_SEARCH_API_KEY!;

if (!endpoint || !apiKey) {
  console.error("❌ Faltan AZURE_SEARCH_ENDPOINT o AZURE_SEARCH_API_KEY en .env.local");
  process.exit(1);
}

const client = new SearchIndexClient(endpoint, new AzureKeyCredential(apiKey));

// ─── Índice: aulai-document-chunks ──────────────────────────────────────────
const documentChunksIndex: SearchIndex = {
  name: "aulai-document-chunks",
  fields: [
    { name: "id",              type: "Edm.String",                    key: true,  searchable: false },
    { name: "document_id",     type: "Edm.String",                    filterable: true,  searchable: false },
    { name: "organization_id", type: "Edm.String",                    filterable: true,  searchable: false },
    { name: "class_ids",       type: "Collection(Edm.String)",        filterable: true,  searchable: false },
    { name: "chunk_index",     type: "Edm.Int32",                                        searchable: false },
    { name: "content",         type: "Edm.String",                    searchable: true,  analyzerName: "es.microsoft" },
    {
      name: "content_vector",
      type: "Collection(Edm.Single)",
      searchable: true,
      vectorSearchDimensions: 3072,
      vectorSearchProfileName: "hnsw-profile",
    },
    { name: "page",            type: "Edm.Int32",                    filterable: true,  searchable: false },
    { name: "section_title",   type: "Edm.String",                    searchable: true,  filterable: false },
  ],
  vectorSearch: {
    profiles: [
      { name: "hnsw-profile", algorithmConfigurationName: "hnsw-algo" },
    ],
    algorithms: [
      {
        name: "hnsw-algo",
        kind: "hnsw",
        parameters: { m: 4, efConstruction: 400, efSearch: 500, metric: "cosine" },
      },
    ],
  },
  semanticSearch: {
    defaultConfigurationName: "aulai-semantic-config",
    configurations: [
      {
        name: "aulai-semantic-config",
        prioritizedFields: {
          contentFields: [{ name: "content" }],
          titleField: { name: "section_title" },
        },
      },
    ],
  },
};

// ─── Índice: aulai-student-questions ────────────────────────────────────────
const studentQuestionsIndex: SearchIndex = {
  name: "aulai-student-questions",
  fields: [
    { name: "id",             type: "Edm.String",               key: true,  searchable: false },
    { name: "message_id",     type: "Edm.String",               filterable: true,  searchable: false },
    { name: "class_id",       type: "Edm.String",               filterable: true,  searchable: false },
    { name: "student_id",     type: "Edm.String",               filterable: true,  searchable: false },
    { name: "content",        type: "Edm.String",               searchable: true,  analyzerName: "es.microsoft" },
    {
      name: "content_vector",
      type: "Collection(Edm.Single)",
      searchable: true,
      vectorSearchDimensions: 3072,
      vectorSearchProfileName: "hnsw-profile",
    },
    { name: "created_at",     type: "Edm.DateTimeOffset",       filterable: true,  sortable: true, searchable: false },
  ],
  vectorSearch: {
    profiles: [
      { name: "hnsw-profile", algorithmConfigurationName: "hnsw-algo" },
    ],
    algorithms: [
      {
        name: "hnsw-algo",
        kind: "hnsw",
        parameters: { m: 4, efConstruction: 400, efSearch: 500, metric: "cosine" },
      },
    ],
  },
};

async function createOrUpdateIndex(index: SearchIndex) {
  try {
    const existing = await client.getIndex(index.name);
    console.log(`  ↺ Índice ya existe: ${index.name} — actualizando...`);
    await client.createOrUpdateIndex({ ...existing, ...index });
    console.log(`  ✓ Actualizado: ${index.name}`);
  } catch (e: unknown) {
    if ((e as { statusCode?: number }).statusCode === 404) {
      console.log(`  + Creando índice: ${index.name}...`);
      await client.createIndex(index);
      console.log(`  ✓ Creado: ${index.name}`);
    } else {
      throw e;
    }
  }
}

async function main() {
  console.log("🔍 Bootstrap de índices Azure AI Search...\n");
  console.log(`  Endpoint: ${endpoint}`);

  await createOrUpdateIndex(documentChunksIndex);
  await createOrUpdateIndex(studentQuestionsIndex);

  console.log("\n✅ Bootstrap completado — índices listos.");
}

main().catch((e) => {
  console.error("❌ Error en bootstrap:", e.message ?? e);
  process.exit(1);
});
