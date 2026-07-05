/**
 * AulAI — Configuración centralizada de Azure
 *
 * En DESARROLLO: lee de process.env (inyectado desde .env.local)
 * En PRODUCCIÓN: usa DefaultAzureCredential + Key Vault vía Managed Identity
 *
 * Uso: import { azureConfig } from "@/lib/azure/config"
 */

import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

export interface AzureConfig {
  // OpenAI
  openai: {
    endpoint: string;
    apiKey: string;
    apiVersion: string;
    chatDeployment: string;
    embeddingDeployment: string;
    imageDeployment: string;
  };
  // AI Search
  search: {
    endpoint: string;
    apiKey: string;
    indexDocuments: string;
    indexQuestions: string;
  };
  // Blob Storage
  storage: {
    accountName: string;
    accountKey: string;
    connectionString: string;
  };
  // Feature flags
  flags: {
    aiKillSwitch: boolean;
    rateLimitMessagesPerDay: number;
  };
}

// ─── Singleton ──────────────────────────────────────────────────────────────
let _config: AzureConfig | null = null;
let _kvClient: SecretClient | null = null;

async function getSecret(name: string, fallback: string): Promise<string> {
  if (process.env.NODE_ENV !== "production") return fallback;
  if (!_kvClient) {
    const kvUrl = process.env.AZURE_KEY_VAULT_URL;
    if (!kvUrl) return fallback;
    _kvClient = new SecretClient(kvUrl, new DefaultAzureCredential());
  }
  try {
    const secret = await _kvClient.getSecret(name);
    return secret.value ?? fallback;
  } catch {
    return fallback;
  }
}

export async function getAzureConfig(): Promise<AzureConfig> {
  if (_config) return _config;

  _config = {
    openai: {
      endpoint: await getSecret("AZURE-OPENAI-ENDPOINT", process.env.AZURE_OPENAI_ENDPOINT ?? ""),
      apiKey: await getSecret("AZURE-OPENAI-API-KEY", process.env.AZURE_OPENAI_API_KEY ?? ""),
      apiVersion: process.env.AZURE_OPENAI_API_VERSION ?? "2024-10-21",
      chatDeployment: process.env.AZURE_OPENAI_CHAT_DEPLOYMENT ?? "gpt-4o",
      embeddingDeployment: process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT ?? "text-embedding-3-large",
      imageDeployment: process.env.AZURE_OPENAI_IMAGE_DEPLOYMENT ?? "dall-e-3",
    },
    search: {
      endpoint: await getSecret("AZURE-SEARCH-ENDPOINT", process.env.AZURE_SEARCH_ENDPOINT ?? ""),
      apiKey: await getSecret("AZURE-SEARCH-API-KEY", process.env.AZURE_SEARCH_API_KEY ?? ""),
      indexDocuments: process.env.AZURE_SEARCH_INDEX_DOCUMENTS ?? "aulai-document-chunks",
      indexQuestions: process.env.AZURE_SEARCH_INDEX_QUESTIONS ?? "aulai-student-questions",
    },
    storage: {
      accountName: process.env.AZURE_STORAGE_ACCOUNT_NAME ?? "aulaistorage",
      accountKey: await getSecret("AZURE-STORAGE-ACCOUNT-KEY", process.env.AZURE_STORAGE_ACCOUNT_KEY ?? ""),
      connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING ?? "UseDevelopmentStorage=true",
    },
    flags: {
      aiKillSwitch: process.env.AI_KILL_SWITCH === "true",
      rateLimitMessagesPerDay: parseInt(process.env.RATE_LIMIT_MESSAGES_PER_DAY ?? "30", 10),
    },
  };

  return _config;
}

// Sync version for non-async contexts (uses env vars only — safe for dev)
export const azureConfigSync = {
  openai: {
    endpoint: process.env.AZURE_OPENAI_ENDPOINT ?? "",
    apiKey: process.env.AZURE_OPENAI_API_KEY ?? "",
    apiVersion: process.env.AZURE_OPENAI_API_VERSION ?? "2024-10-21",
    chatDeployment: process.env.AZURE_OPENAI_CHAT_DEPLOYMENT ?? "gpt-4o",
    embeddingDeployment: process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT ?? "text-embedding-3-large",
    imageDeployment: process.env.AZURE_OPENAI_IMAGE_DEPLOYMENT ?? "dall-e-3",
  },
  search: {
    endpoint: process.env.AZURE_SEARCH_ENDPOINT ?? "",
    apiKey: process.env.AZURE_SEARCH_API_KEY ?? "",
    indexDocuments: process.env.AZURE_SEARCH_INDEX_DOCUMENTS ?? "aulai-document-chunks",
    indexQuestions: process.env.AZURE_SEARCH_INDEX_QUESTIONS ?? "aulai-student-questions",
  },
  storage: {
    accountName: process.env.AZURE_STORAGE_ACCOUNT_NAME ?? "aulaistorage",
    accountKey: process.env.AZURE_STORAGE_ACCOUNT_KEY ?? "",
    connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING ?? "UseDevelopmentStorage=true",
  },
  flags: {
    aiKillSwitch: process.env.AI_KILL_SWITCH === "true",
    rateLimitMessagesPerDay: parseInt(process.env.RATE_LIMIT_MESSAGES_PER_DAY ?? "30", 10),
  },
} satisfies AzureConfig;
